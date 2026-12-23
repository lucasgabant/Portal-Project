// Both portal pages load this script after the form.
const byId = id => document.getElementById(id);
const form = byId('form-login');
const login = byId('tela-login');
const area = byId('restrict-area');
const teacherPage = location.pathname.endsWith('portalprof.html');
const main = area.querySelector('main');
const message = document.createElement('p');
message.setAttribute('role', 'alert');
form.append(message);
const submit = form.querySelector('[type="submit"]') || form.querySelector('button');
submit.disabled = true;
form.addEventListener('submit', event => event.preventDefault());

function line(parent, tag, value) {
    const el = document.createElement(tag);
    el.textContent = value;
    parent.append(el);
    return el;
}

const learningStyles = document.createElement('style');
learningStyles.textContent = `.learning {margin:1rem 0; color:#193449; overflow-wrap:anywhere}
.learning details,.learning>div>details {margin:.65rem 0;padding:.65rem;border-left:3px solid #76b5ac;background:#f5faf9}
.learning summary {cursor:pointer;font-weight:600; padding:.45rem;color:#145c56}
.learning form {display:grid;gap:.7rem;max-width:38rem;padding:.6rem}
.learning label {display:grid;gap:.25rem;font-size:.9rem}
.learning input,.learning textarea {box-sizing:border-box;min-width:0;width:100%;padding:.65rem;border:1px solid #96b2ae;border-radius:6px;background:white;color:#193449;font:inherit}
.learning textarea {min-height:6rem}
.learning p {white-space:pre-wrap;margin:.5rem 0}
.learning h4 {margin:1rem 0 .5rem}
.learning button,.learning a {cursor:pointer;margin:.45rem;padding:.55rem .85rem;background:#14655d;color:white;border:0;border-radius:6px;font:inherit}
.learning a {display:inline-block}
.learning button:disabled {opacity:.55}
.learning [role=alert] {color:#943921}
@media(max-width:700px){.learning details {padding:.25rem}}`;
document.head.append(learningStyles);

async function start() {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');
    const db = createClient('https://pagiltepjrhnuhjvenzr.supabase.co', 'sb_publishable_N69Noqw6dtGz-aECGdzibQ_LmZrC37a', {
        auth: {persistSession: false, detectSessionInUrl: false}
    });
    function reset() {
        area.classList.add('hidden');
        login.classList.remove('hidden');
        main.replaceChildren();
        form.reset();
    }
    db.auth.onAuthStateChange(event => {
        if (event === 'SIGNED_OUT') reset();
    });
    byId('btn-logout').onclick = async () => {
        reset();
        try { await db.auth.signOut({scope: 'local'}); }
        finally { location.reload(); }
    };
    async function dashboard(user) {
        const {data: profile} = await db.from('users').select('id,user_name,role')
            .eq('user_id', user.id).maybeSingle().throwOnError();
        const teacher = ['teacher','admin'].includes(profile?.role?.toLowerCase());
        if (teacher !== teacherPage) return false;

        let query = db.from('courses').select('id,title,description,is_active').order('id');
        if (teacher) query = query.eq('teacher_id', user.id);
        const {data: courses} = await query.throwOnError();
        const {data: roster} = teacher && courses.length
            ? await db.from('enrollments').select('course_id,student_id,status')
                .in('course_id', courses.map(c => c.id)).throwOnError()
            : {data: []};

        main.replaceChildren();
        const name = profile?.user_name || user.email;
        if (!teacher) line(main, 'h1', 'Welcome, ' + name);
        const list = document.createElement('section');
        main.append(list);
        list.id = 'course-list';
        const header = line(list, 'header', '');
        header.className = 'course-heading';
        line(header, teacher ? 'h1' : 'h2', teacher ? 'My Courses and Enrollments' : 'My courses');
        const notice = line(list, 'p', '');
        notice.setAttribute('role','status');
        if (!courses.length) notice.textContent = teacher ? 'Create your first course to start adding lessons.' : 'No active enrollments.';
        const cards = line(list, 'div', '');
        function mountCourse(card, course) {
            const section = (parent, label, key) => {
                const box = line(parent, 'details', '');
                box.dataset.key = key;
                line(box, 'summary', label);
                return box;
            };
            const root = section(card, 'Modules & classes', 'root');
            root.className = 'learning';
            const status = line(root, 'p', '');
            status.setAttribute('role', 'status');
            const body = line(root, 'div', '');
            let busy = false;
            const order = (a,b) => (a.position ?? Infinity) - (b.position ?? Infinity) || a.id - b.id;
            const fields = {
                modules: ['title','description','position'],
                lessons: ['title','description','position'],
                materials: ['title','external_url'],
                activities: ['title','description','instructions','due_at'],
                submissions: ['answer_text'],
                feedbacks: ['comment','grade','additional_comments']
            };
            const labels = {title:'Title', description:'Description', position:'Position',
                external_url:'HTTPS link', instructions:'Instructions', due_at:'Deadline (local time)',
                answer_text:'Your answer', comment:'Feedback', grade:'Grade', additional_comments:'Additional comments'};
            const buckets = {materials:'course-materials', submissions:'student-submissions'};
            const date = value => new Date(value).toLocaleString();
            const mime = 'application/pdf,audio/mpeg,audio/mp4,audio/wav,audio/webm,audio/ogg,image/png,image/jpeg,video/mp4';

            function attachment(parent, table, path) {
                if (!path) return;
                const btn = line(parent, 'button', 'Download attachment');
                btn.type = 'button';
                btn.onclick = async () => {
                    btn.disabled = true;
                    try {
                        const {data,error} = await db.storage.from(buckets[table]).download(path);
                        if (error) throw error;
                        const link = document.createElement('a');
                        link.href = URL.createObjectURL(data);
                        link.download = path.split('/').pop();
                        link.click();
                        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
                    } catch { status.textContent = 'Download failed. Check your access and try again.'; }
                    finally { btn.disabled = false; }
                };
            }

            function editor(parent, table, label, relation, row) {
                const panel = section(parent, label, 'editor');
                const form = line(panel, 'form', '');
                const inputs = {};
                for (const key of fields[table]) {
                    const wrap = line(form, 'label', labels[key]);
                    const long = ['description','instructions','answer_text','comment','additional_comments'].includes(key);
                    const input = inputs[key] = line(wrap, long ? 'textarea' : 'input', '');
                    input.name = key;
                    input.required = key === 'title' || key === 'comment';
                    if (!long) input.type = ({position:'number',grade:'number',due_at:'datetime-local',external_url:'url'})[key] || 'text';
                    if (key === 'grade') input.step = 'any';
                    input.value = row?.[key] ?? '';
                    if (key === 'due_at' && row?.due_at) {
                        const d = new Date(row.due_at);
                        input.value = new Date(+d - d.getTimezoneOffset()*60000).toISOString().slice(0,16);
                    }
                }
                let picker, uploaded;
                if (!row && buckets[table]) {
                    picker = line(line(form, 'label', 'Attachment · PDF, audio, MP4, PNG or JPEG · 20 MB max'), 'input', '');
                    picker.type = 'file';
                    picker.accept = mime;
                    picker.onchange = () => { uploaded = null; };
                }
                const note = line(form, 'span', '');
                note.setAttribute('role','alert');
                const save = line(form, 'button', row ? 'Save changes' : label);
                save.type = 'submit';
                form.onsubmit = async event => {
                    event.preventDefault();
                    if (busy) return;
                    busy = save.disabled = true;
                    note.textContent = 'Saving…';
                    try {
                        const values = {};
                        for (const [key,input] of Object.entries(inputs)) {
                            const v = input.value.trim();
                            if (input.required && !v) { note.textContent = 'Complete the required fields.'; return; }
                            values[key] = !v ? null : key === 'due_at' ? new Date(v).toISOString() : input.type === 'number' ? Number(v) : v;
                        }
                        const file = picker?.files[0];
                        if (values.external_url && new URL(values.external_url).protocol !== 'https:') {
                            note.textContent = 'Use an HTTPS link.'; return;
                        }
                        if (table === 'materials' && !values.external_url && !file && !row?.storage_path) {
                            note.textContent = 'Add a link or a file.'; return;
                        }
                        if (table === 'submissions' && !values.answer_text && !file) {
                            note.textContent = 'Add an answer or a file.'; return;
                        }
                        if (file && !uploaded) {
                            if (!mime.split(',').includes(file.type) || file.size > 20971520) {
                                note.textContent = 'Unsupported format or file larger than 20 MB.'; return;
                            }
                            const prefix = table === 'materials' ? relation.lesson_id : relation.activity_id + '/' + user.id;
                            const path = prefix + '/' + crypto.randomUUID() + '-' + file.name.replace(/[^a-zA-Z0-9_.-]/g,'_').slice(-96);
                            const {error} = await db.storage.from(buckets[table]).upload(path,file);
                            if (error) throw error;
                            uploaded = path;
                        }
                        if (uploaded) values[table === 'materials' ? 'storage_path' : 'file_path'] = uploaded;
                        if (table === 'materials' && !row) values.material_type = file?.type || 'link';
                        const request = row ? db.from(table).update(values).eq('id',row.id)
                            : db.from(table).insert({...relation,...values});
                        await request.select('id').single().throwOnError();
                        form.reset();
                        panel.open = false;
                        save.hidden = true;
                        note.textContent = 'Saved.';
                        await refresh();
                    } catch { note.textContent = 'Save failed. Check the fields, deadline and permissions.'; }
                    finally { busy = save.disabled = false; }
                };
            }

            function renderLesson(parent, lesson) {
                const page = section(parent, lesson.title || 'Lesson', 'lesson'+lesson.id);
                line(page,'p',lesson.description);
                if (teacher) editor(page,'lessons','Edit lesson',{},lesson);
                line(page,'h4','Materials');
                for (const m of lesson.materials.sort(order)) {
                    const item = line(page,'div','');
                    line(item,'strong',m.title);
                    if (m.external_url && /^https:\/\//i.test(m.external_url)) {
                        const link = line(item,'a','Open resource ↗');
                        link.href = m.external_url;
                        link.target = '_blank';
                        link.rel = 'noopener noreferrer';
                    }
                    attachment(item,'materials',m.storage_path);
                    if (teacher) editor(item,'materials','Edit material',{},m);
                }
                if (teacher) editor(page,'materials','Add material',{lesson_id:lesson.id});
                line(page,'h4','Activities');
                for (const a of lesson.activities.sort(order)) {
                    const task = section(page,a.title || 'Activity','task'+a.id);
                    line(task,'p',a.description);
                    line(task,'p',a.instructions);
                    if (a.due_at) line(task,'strong','Due '+date(a.due_at));
                    if (teacher) editor(task,'activities','Edit activity',{},a);
                    else if (!profile?.id || profile.role?.toLowerCase() !== 'student') line(task,'p','A student profile is required to submit.');
                    else if (a.due_at && new Date(a.due_at)<new Date()) line(task,'p','Submissions closed.');
                    else editor(task,'submissions','Submit answer',{activity_id:a.id,student_id:profile.id});
                    line(task,'h4',teacher ? 'Submissions' : 'My submissions');
                    if (!a.submissions.length) line(task,'p','No submissions yet.');
                    for (const s of a.submissions.sort(order)) {
                        const item = section(task,(teacher ? 'Student #'+s.student_id+' · ' : '')+date(s.submitted_at || s.created_at),'submission'+s.id);
                        line(item,'p',s.answer_text);
                        attachment(item,'submissions',s.file_path);
                        for (const f of s.feedbacks.sort(order)) {
                            line(item,'strong','Feedback'+(f.grade == null ? '' : ' · Grade '+f.grade));
                            line(item,'p',f.comment);
                            line(item,'p',f.additional_comments);
                            if (teacher && f.teacher_id === profile.id) editor(item,'feedbacks','Edit feedback',{},f);
                        }
                        if (teacher) editor(item,'feedbacks','Add feedback',{submission_id:s.id,teacher_id:profile.id});
                    }
                }
                if (teacher) editor(page,'activities','Add activity',{lesson_id:lesson.id});
            }

            async function refresh() {
                status.textContent = 'Loading…';
                try {
                    const {data} = await db.from('modules')
                        .select('*,lessons(*,materials(*),activities(*,submissions(*,feedbacks(*))))')
                        .eq('course_id',course.id).throwOnError();
                    const expanded = new Set([...body.querySelectorAll('details[open]')].map(el => el.dataset.key));
                    const fragment = document.createDocumentFragment();
                    if (!data.length) line(fragment,'p','No modules published yet.');
                    for (const m of data.sort(order)) {
                        const box = section(fragment,m.title || 'Module','module'+m.id);
                        line(box,'p',m.description);
                        if (teacher) editor(box,'modules','Edit module',{},m);
                        for (const lesson of m.lessons.sort(order)) renderLesson(box,lesson);
                        if (teacher) editor(box,'lessons','Add lesson',{module_id:m.id});
                    }
                    if (teacher) editor(fragment,'modules','Add module',{course_id:course.id});
                    body.replaceChildren(fragment);
                    for (const el of body.querySelectorAll('details')) el.open = expanded.has(el.dataset.key);
                    status.textContent = '';
                } catch {
                    status.textContent = 'Unable to refresh. Close and reopen Modules & classes to retry.';
                }
            }
            root.ontoggle = () => {
                if (root.open && !busy) {
                    busy = true;
                    refresh().finally(() => { busy = false; });
                }
            };
        }

        function renderCourse(course, first = false) {
            const card = document.createElement('article');
            card.className = 'module-card';
            if (first) cards.prepend(card);
            else cards.append(card);
            line(card, 'h3', course.title || 'Course ' + course.id);
            line(card, 'p', course.description || '');
            if (teacher) {
                const rows = roster.filter(row => row.course_id === course.id);
                line(card, 'strong', (course.is_active ? 'Active' : 'Inactive') + ' · Enrollments: ' + rows.length);
                for (const row of rows) line(card, 'p', (row.student_id || 'Unassigned') + ' · ' + (row.status || 'Pending'));
            }
            mountCourse(card, course);
        }
        for (const course of courses) renderCourse(course);
        if (teacher) {
            byId('teacher-name').textContent = name;
            byId('teacher-avatar').textContent = name[0].toUpperCase();
            main.append(byId('new-course-template').content.cloneNode(true));
            const editor = byId('course-editor');
            const courseForm = byId('course-form');
            const title = byId('course-title');
            const error = courseForm.querySelector('[role=alert]');
            const create = courseForm.querySelector('[type=submit]');
            const cancel = byId('cancel-course');
            const open = line(header, 'button', '+ New Course');
            open.className = 'course-primary';
            const tabs = [byId('course-tab'), byId('create-tab')];
            function showEditor(editing) {
                list.hidden = editing;
                editor.hidden = !editing;
                tabs.forEach((tab, i) => {
                    const current = i === Number(editing);
                    tab.classList.toggle('active', current);
                    if (current) tab.setAttribute('aria-current','page');
                    else tab.removeAttribute('aria-current');
                });
                window.scrollTo(0,0);
                if (editing) title.focus();
            }
            tabs[0].onclick = () => showEditor(false);
            open.onclick = tabs[1].onclick = () => showEditor(true);
            cancel.onclick = () => {
                courseForm.reset();
                error.textContent = '';
                showEditor(false);
            };
            courseForm.onsubmit = async event => {
                event.preventDefault();
                if (create.disabled) return;
                const value = title.value.trim();
                if (!value) {
                    error.textContent = 'Enter a course title.';
                    title.focus();
                    return;
                }
                error.textContent = '';
                create.disabled = cancel.disabled = true;
                create.textContent = 'Creating…';
                try {
                    const {data} = await db.from('courses').insert({
                        teacher_id: user.id, title: value, is_active: true,
                        description: byId('course-description').value.trim() || null
                    }).select('id,title,description,is_active').single().throwOnError();
                    if (!courseForm.isConnected) return;
                    renderCourse(data, true);
                    courseForm.reset();
                    notice.textContent = 'Course created: ' + data.title;
                    showEditor(false);
                } catch {
                    error.textContent = 'Could not confirm creation. Check your courses and connection before retrying.';
                } finally {
                    create.disabled = cancel.disabled = false;
                    create.textContent = 'Create Course';
                }
            };
        } else {
            byId('user-name').textContent = name;
            byId('user-avatar').textContent = name[0].toUpperCase();
            byId('link-modules').textContent = 'My courses';
            byId('link-modules').onclick = e => { e.preventDefault(); list.scrollIntoView(); };
            byId('link-dashboard').onclick = e => { e.preventDefault(); main.firstChild.scrollIntoView(); };
        }
        login.classList.add('hidden');
        area.classList.remove('hidden');
        return true;
    }
    submit.disabled = false;
    form.addEventListener('submit', async () => {
        if (submit.disabled) return;
        submit.disabled = true;
        message.textContent = 'Signing in…';
        try {
            const {data, error} = await db.auth.signInWithPassword({
                email: byId('email').value.trim(), password: byId('pass').value
            });
            if (error) {
                message.textContent = 'Unable to sign in. Check your email and password.';
            } else if (!await dashboard(data.user)) {
                await db.auth.signOut({scope:'local'});
                message.textContent = 'Please use the ' + (teacherPage ? 'student' : 'teacher') + ' portal.';
            } else message.textContent = '';
        } catch {
            reset();
            message.textContent = 'Unable to load your portal. Please try again.';
            await db.auth.signOut({scope:'local'}).catch(() => {});
        } finally {
            byId('pass').value = '';
            submit.disabled = false;
        }
    });
}
start().catch(() => { message.textContent = 'Unable to connect. Reload the page to try again.'; });
