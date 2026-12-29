// Both portal pages load this script after the form.
// Remove one-time credentials before making any external requests.
const authLink = new URLSearchParams(location.hash.slice(1));
if (['invite','access_token','refresh_token','error','error_code','type'].some(key=>authLink.has(key))) {
    history.replaceState(null,'',location.pathname);
}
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
    const back = () => {
        const link = line(form, 'a', 'Back to sign in');
        link.href = location.pathname;
        link.className = 'password-link';
    };
    const action = authLink.get('type');
    const legacy = !teacherPage && authLink.get('invite');
    const recovery = action === 'recovery';
    if (authLink.has('error') || authLink.has('error_code')) {
        message.textContent = 'This link is invalid or expired. Request a new link below.';
    } else if (legacy || recovery || action === 'invite') {
        const heading = login.querySelector('h2');
        const hint = login.querySelector('.login-header p');
        heading.textContent = recovery ? 'Reset your password' : 'Activate your account';
        hint.textContent = 'Choose a password with at least 10 characters.';
        byId('email').closest('.input-group').remove();
        const password = byId('pass');
        password.minLength = 10;
        password.autocomplete = 'new-password';
        password.closest('.input-group').querySelector('label').textContent = 'New password';
        const confirm = password.closest('.input-group').cloneNode(true);
        confirm.querySelector('input').id = 'repeat-password';
        confirm.querySelector('label').htmlFor = 'repeat-password';
        confirm.querySelector('label').textContent = 'Confirm password';
        form.insertBefore(confirm,submit);
        submit.textContent = recovery ? 'Save new password' : 'Activate account';
        back();
        let session;
        if (!legacy) {
            const access_token = authLink.get('access_token');
            const refresh_token = authLink.get('refresh_token');
            try {
                if (!access_token || !refresh_token) throw Error();
                const verified = await db.auth.setSession({access_token,refresh_token});
                if (verified.error || !verified.data.session) throw Error();
                session = verified.data.session;
                hint.textContent = 'Set a password of at least 10 characters for ' + session.user.email + '.';
            } catch {
                message.textContent = 'This link is invalid or expired. Return to sign in to request another link.';
                return;
            }
        }
        submit.disabled = false;
        form.onsubmit = async event => {
            event.preventDefault();
            if (submit.disabled) return;
            if (password.value !== byId('repeat-password').value) {
                message.textContent = 'Passwords do not match.';
                return;
            }
            submit.disabled = true;
            try {
                if (!session) {
                    const verified = await db.auth.verifyOtp({type:'invite',token_hash:legacy});
                    if (verified.error || !verified.data.session) {
                        message.textContent = 'Invalid or expired link. Contact your instructor.';
                        return;
                    }
                    session = verified.data.session;
                }
                const {error} = await db.auth.updateUser({password:password.value});
                if (error) { message.textContent = error.message; return; }
                form.reset();
                await db.auth.signOut({scope:'global'}).catch(()=>{});
                location.replace(location.pathname + (recovery ? '?reset=1' : '?activated=1'));
            } catch { message.textContent = 'Connection failed. Please try again.'; }
            finally { submit.disabled = false; }
        };
        return;
    }
    if (location.search === '?activated=1') message.textContent = 'Account activated. Sign in with your email and new password.';
    if (location.search === '?reset=1') message.textContent = 'Password updated. Sign in with your new password.';
    const forgot = line(form,'button','Forgot password?');
    forgot.className = 'password-link';
    forgot.type = 'button';
    forgot.onclick = () => {
        forgot.remove();
        byId('pass').closest('.input-group').remove();
        login.querySelector('h2').textContent = 'Reset your password';
        login.querySelector('.login-header p').textContent = 'Enter your account email to request a reset link.';
        message.textContent = '';
        submit.textContent = 'Send reset link';
        back();
        byId('email').focus();
    };
    async function requestReset() {
        const redirectTo = 'https://lucasgabant.github.io/Portal-Project/' + (teacherPage ? 'portalprof.html' : 'portalaluno.html');
        try {
            const {error} = await db.auth.resetPasswordForEmail(byId('email').value.trim(),{redirectTo});
            message.textContent = error ? 'Email delivery is unavailable. Try later or contact your instructor.'
                : 'If your account is eligible, check your inbox and spam folder for a reset link.';
        } catch { message.textContent = 'Connection failed. Try again.'; }
    }
    const blockedMessage = 'Your portal access is inactive. Contact your instructor.';
    let stopWatching = () => {};
    function watchAccess(user, refreshMetrics) {
        stopWatching();
        let stopped = false, checking = false;
        async function verify() {
            if (stopped || checking || document.hidden) return;
            checking = true;
            try {
                const {data, error} = await db.from('users').select('portal_enabled')
                    .eq('user_id',user.id).maybeSingle();
                if (stopped || error) return;
                if (data?.portal_enabled) return refreshMetrics();
                reset();
                message.textContent = blockedMessage;
                await db.auth.signOut({scope:'local'});
            } catch {
                // The database still enforces access if the browser is offline.
            } finally { checking = false; }
        }
        const timer = setInterval(verify,30000);
        document.addEventListener('visibilitychange',verify);
        window.addEventListener('focus',verify);
        stopWatching = () => {
            stopped = true;
            clearInterval(timer);
            document.removeEventListener('visibilitychange',verify);
            window.removeEventListener('focus',verify);
        };
    }
    const dashboardTemplate = byId("aba-dashboard")?.cloneNode(true);
    function reset() {
        stopWatching();
        area.querySelectorAll('dialog').forEach(dialog => dialog.remove());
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
    function passwordSettings(user) {
        const logout = byId('btn-logout');
        let button = byId('change-password');
        if (!button) {
            button = document.createElement('button');
            button.id = 'change-password';
            button.type = 'button';
            button.textContent = 'Change password';
            logout.before(button);
        }
        button.onclick = () => {
            const dialog = line(area,'dialog','');
            dialog.className = 'password-settings';
            const panel = line(dialog,'form','');
            line(panel,'h2','Change password').id = 'password-heading';
            dialog.setAttribute('aria-labelledby','password-heading');
            const fields = ['Current password','New password (10+ characters)','Confirm new password'].map((text,i)=>{
                const label = line(panel,'label',text);
                const input = line(label,'input','');
                input.type = 'password';
                input.required = true;
                input.autocomplete = i ? 'new-password' : 'current-password';
                if (i) input.minLength = 10;
                return input;
            });
            const [current,next,repeat] = fields;
            const feedback = line(panel,'p','');
            feedback.setAttribute('role','alert');
            const save = line(panel,'button','Save password');
            save.className = 'btn-portal';
            save.type = 'submit';
            const cancel = line(panel,'button','Cancel');
            cancel.className = 'password-link';
            cancel.type = 'button';
            cancel.onclick = () => dialog.close();
            dialog.onclose = () => dialog.remove();
            dialog.oncancel = event => { if (save.disabled) event.preventDefault(); };
            panel.onsubmit = async event => {
                event.preventDefault();
                if (save.disabled) return;
                if (next.value !== repeat.value) {
                    feedback.textContent = 'Passwords do not match.';
                    return;
                }
                save.disabled = cancel.disabled = true;
                try {
                    const verified = await db.auth.signInWithPassword({email:user.email,password:current.value});
                    if (verified.error || verified.data.user?.id !== user.id) {
                        feedback.textContent = 'Could not verify the current password.';
                        return;
                    }
                    const {error} = await db.auth.updateUser({password:next.value});
                    if (error) { feedback.textContent = error.message; return; }
                    panel.reset();
                    dialog.close();
                    await db.auth.signOut({scope:'global'}).catch(()=>{});
                    location.replace(location.pathname+'?reset=1');
                } catch { feedback.textContent = 'Connection failed. Please try again.'; }
                finally { save.disabled = cancel.disabled = false; }
            };
            dialog.showModal();
        };
    }
    async function dashboard(user) {
        const {data: profile} = await db.from('users').select('id,user_name,role,portal_enabled')
            .eq('user_id', user.id).maybeSingle().throwOnError();
        if (!profile || !profile.portal_enabled) throw new Error(blockedMessage);
        const teacher = ['teacher','admin'].includes(profile?.role?.toLowerCase());
        if (teacher !== teacherPage) return false;

        let query = db.from('courses').select('id,title,description,is_active').order('id');
        if (teacher) query = query.eq('teacher_id', user.id);
        const {data: courses} = await query.throwOnError();
        let roster = [], students = [];
        async function loadRoster() {
            if (!teacher || !courses.length) return;
            const rows = await db.from('enrollments').select('id,course_id,student_id,status')
                .in('course_id', courses.map(c => c.id)).order('course_id').throwOnError();
            const profiles = await db.from('users').select('id,user_id,user_name,email,contact_email,portal_enabled,toefl_itp_level')
                .neq('user_id',user.id).order('user_name').throwOnError();
            roster = rows.data;
            students = profiles.data.filter(p => roster.some(r => r.student_id === p.user_id));
        }
        await loadRoster();

        const overview = teacher ? null : dashboardTemplate.cloneNode(true);
        const name = profile?.user_name || user.email;
        if (teacher) main.replaceChildren();
        else {
            overview.querySelector('h1').textContent = 'Welcome back, ' + name;
            main.replaceChildren(overview);
        }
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

            function visibilityControls(box, table, row, parentActive) {
                const moduleRow = table === 'modules';
                const kind = moduleRow ? 'module' : 'lesson';
                const label = row.title || kind + ' #' + row.id;
                const summary = box.querySelector('summary');
                const badge = line(summary,'span',row.is_active ? 'Active' : 'Inactive');
                badge.className = 'enrollment-status content-status';
                badge.dataset.status = row.is_active ? 'active' : 'inactive';
                if (row.is_active && !parentActive) {
                    line(box,'p','Hidden from students because the course or module is inactive.');
                }
                const tools = line(box,'div','');
                tools.className = 'course-tools content-tools';
                const toggle = line(tools,'button',row.is_active ? 'Deactivate' : 'Activate');
                const remove = line(tools,'button','Delete ' + kind);
                remove.className = 'remove';
                toggle.onclick = () => confirmAction(false);
                remove.onclick = () => confirmAction(true);

                function confirmAction(deleting) {
                    if (busy) return;
                    const verb = deleting ? 'Delete' : toggle.textContent;
                    const dependencies = moduleRow ? 'lessons' : 'materials or activities';
                    const dialog = line(area,'dialog','');
                    dialog.className = 'roster-dialog';
                    line(dialog,'h2',verb + ' ' + kind + '?').id = 'content-action-title';
                    dialog.setAttribute('aria-labelledby','content-action-title');
                    line(dialog,'strong',label);
                    line(dialog,'p',deleting
                        ? 'Deletion is permanent. Only an empty ' + kind + ' can be deleted. Deactivate it to preserve its content.'
                        : row.is_active
                            ? 'Students will lose access to this ' + kind + ' and everything inside it. All work is preserved.'
                            : parentActive ? 'Students with active access will see this ' + kind + ' again.'
                                : 'This ' + kind + ' will stay hidden until its parent is active.');
                    const error = line(dialog,'p','');
                    error.setAttribute('role','alert');
                    const actions = line(dialog,'div','');
                    actions.className = 'roster-actions';
                    const cancel = line(actions,'button','Cancel');
                    const confirm = line(actions,'button',verb + ' ' + kind);
                    confirm.className = deleting ? 'danger' : 'course-primary';
                    cancel.onclick = () => dialog.close();
                    dialog.onclose = () => dialog.remove();
                    dialog.oncancel = event => { if (busy) event.preventDefault(); };
                    confirm.onclick = async () => {
                        if (busy) return;
                        busy = confirm.disabled = cancel.disabled = true;
                        try {
                            const target = db.from(table);
                            const request = deleting ? target.delete() : target.update({is_active:!row.is_active});
                            await request.eq('id',row.id).eq('is_active',row.is_active)
                                .select('id').single().throwOnError();
                            dialog.close();
                            await refresh();
                            if (!status.textContent) status.textContent = label +
                                (deleting ? ' deleted.' : row.is_active ? ' deactivated.' : ' activated.');
                        } catch (err) {
                            error.textContent = err.code === '23503'
                                ? 'This ' + kind + ' has ' + dependencies + '. Deactivate it instead.'
                                : 'Unable to confirm the change. Reopen the course and try again.';
                        } finally {
                            busy = confirm.disabled = cancel.disabled = false;
                        }
                    };
                    dialog.showModal();
                    cancel.focus();
                }
            }
            function renderLesson(parent, lesson, moduleActive) {
                const page = section(parent, lesson.title || 'Lesson', 'lesson'+lesson.id);
                if (teacher) visibilityControls(page,'lessons',lesson,course.is_active && moduleActive);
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
                if (!teacher && !lesson.activities.length) {
                    let done = lesson.lesson_completions.length > 0;
                    const toggle = line(page,'button','');
                    const note = line(page,'p','');
                    note.setAttribute('role','status');
                    function paint() {
                        toggle.textContent = done ? 'Undo completion' : 'Mark as completed';
                        note.textContent = done ? '✓ Completed' : '';
                    }
                    paint();
                    toggle.onclick = async () => {
                        toggle.disabled = true;
                        try {
                            const table = db.from('lesson_completions');
                            const query = done ? table.delete().eq('lesson_id',lesson.id).eq('student_id',user.id)
                                : table.insert({lesson_id:lesson.id});
                            await query.select('lesson_id').single().throwOnError();
                            done = !done;
                            paint();
                        } catch {
                            note.textContent = 'Unable to confirm completion. Reopen Modules & classes and try again.';
                        } finally { toggle.disabled = false; }
                    };
                } else line(page,'h4','Activities');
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
                        const item = section(task,(teacher ? (students.find(p => p.id === s.student_id)?.user_name || 'Student #'+s.student_id)+' · ' : '')+date(s.submitted_at || s.created_at),'submission'+s.id);
                        if (s.answer_text) {
                            const answer = line(item,'p',s.answer_text);
                            answer.className = 'student-answer';
                            answer.style.whiteSpace = 'pre-wrap';
                        }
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
                        .select('*,lessons(*,' + (teacher ? '' : 'lesson_completions(lesson_id),') + 'materials(*),activities(*,submissions(*,feedbacks(*))))')
                        .eq('course_id',course.id).throwOnError();
                    const expanded = new Set([...body.querySelectorAll('details[open]')].map(el => el.dataset.key));
                    const fragment = document.createDocumentFragment();
                    if (!data.length) line(fragment,'p','No modules published yet.');
                    for (const m of data.sort(order)) {
                        const box = section(fragment,m.title || 'Module','module'+m.id);
                        if (teacher) visibilityControls(box,'modules',m,course.is_active);
                        line(box,'p',m.description);
                        if (teacher) editor(box,'modules','Edit module',{},m);
                        for (const lesson of m.lessons.sort(order)) renderLesson(box,lesson,m.is_active);
                        if (teacher) editor(box,'lessons','Add lesson',{module_id:m.id});
                    }
                    if (teacher) editor(fragment,'modules','Add module',{course_id:course.id});
                    body.replaceChildren(fragment);
                    for (const el of body.querySelectorAll('details')) el.open = expanded.has(el.dataset.key);
                    status.textContent = '';
                    if (teacher && reviewing) {
                        const replies = body.querySelectorAll('details[data-key^="submission"]');
                        for (const reply of replies) {
                            for (let node = reply; node && node !== root; node = node.parentElement)
                                if (node.tagName === 'DETAILS') node.open = true;
                        }
                        status.textContent = replies.length ? 'Submissions: ' + replies.length : 'No submissions yet.';
                        replies[0]?.scrollIntoView({block:'center'});
                    }
                } catch {
                    status.textContent = 'Unable to refresh. Close and reopen Modules & classes to retry.';
                }
            }
            let reviewing = false;
            if (teacher) {
                const review = line(card,'button','View submissions');
                review.type = 'button';
                card.querySelector('.course-tools').append(review);
                review.onclick = async () => {
                    if (busy) return;
                    reviewing = busy = review.disabled = true;
                    root.open = true;
                    try { await refresh(); }
                    finally { reviewing = busy = review.disabled = false; }
                };
            }
            root.ontoggle = () => {
                if (root.open && !busy) {
                    busy = true;
                    refresh().finally(() => { busy = false; });
                }
            };
        }

        let refreshCourseDirectory;
        function attachCourseActions(card, course, heading, description, count) {
            const tools = line(card,'div','');
            tools.className = 'course-tools';
            const edit = line(tools,'button','Edit course');
            const toggle = line(tools,'button','');
            const remove = line(tools,'button','Delete course');
            remove.className = 'remove';
            function syncCard() {
                heading.textContent = course.title || 'Course ' + course.id;
                description.textContent = course.description || '';
                count.textContent = (course.is_active ? 'Active' : 'Inactive') + ' · Enrollments: ' +
                    roster.filter(r => r.course_id === course.id).length;
                toggle.textContent = course.is_active ? 'Deactivate' : 'Activate';
                tools.setAttribute('aria-label','Manage ' + heading.textContent);
                tools.setAttribute('role','group');
            }
            syncCard();
            edit.onclick = () => manage('edit');
            toggle.onclick = () => manage('toggle');
            remove.onclick = () => manage('delete');
            function manage(action) {
                const editing = action === 'edit', deleting = action === 'delete';
                const verb = deleting ? 'Delete' : course.is_active ? 'Deactivate' : 'Activate';
                const popup = line(area,'dialog','');
                popup.className = 'roster-dialog course-dialog';
                const form = line(popup,'form','');
                line(form,'h2',editing ? 'Edit course' : verb + ' course?').id = 'course-action-title';
                popup.setAttribute('aria-labelledby','course-action-title');
                let title, details;
                if (editing) {
                    title = line(line(form,'label','Course title'),'input','');
                    title.required = true;
                    title.value = course.title || '';
                    details = line(line(form,'label','Description (optional)'),'textarea','');
                    details.rows = 5;
                    details.value = course.description || '';
                } else {
                    line(form,'strong',heading.textContent);
                    line(form,'p',deleting
                        ? 'Deletion is permanent. Only courses without modules or enrollments can be deleted. To keep the records, deactivate the course instead.'
                        : course.is_active
                            ? 'Students will lose access until you reactivate the course. All content and enrollments will be kept.'
                            : 'Students with an active enrollment will regain access to all course content.');
                }
                const error = line(form,'p','');
                error.setAttribute('role','alert');
                const actions = line(form,'div','');
                actions.className = 'roster-actions';
                const cancel = line(actions,'button','Cancel');
                cancel.type = 'button';
                cancel.onclick = () => popup.close();
                const confirm = line(actions,'button',editing ? 'Save changes' : verb + ' course');
                confirm.type = 'submit';
                confirm.className = deleting ? 'danger' : 'course-primary';
                popup.onclose = () => popup.remove();
                popup.oncancel = e => { if (confirm.disabled) e.preventDefault(); };
                form.onsubmit = async e => {
                    e.preventDefault();
                    if (confirm.disabled) return;
                    if (editing && !title.value.trim()) {
                        error.textContent = 'Enter a course title.';
                        title.focus();
                        return;
                    }
                    const table = db.from('courses');
                    const update = editing
                        ? {title:title.value.trim(),description:details.value.trim() || null}
                        : {is_active:!course.is_active};
                    let request = (deleting ? table.delete() : table.update(update))
                        .eq('id',course.id).eq('teacher_id',user.id);
                    // Check the previous state without putting a long description in the URL.
                    for (const key of ['title','is_active']) {
                        request = course[key] == null ? request.is(key,null) : request.eq(key,course[key]);
                    }
                    confirm.disabled = cancel.disabled = true;
                    error.textContent = '';
                    let saved;
                    try {
                        const response = await request.select('id,title,description,is_active').single().throwOnError();
                        saved = response.data;
                    } catch (err) {
                        error.textContent = err.code === '23503'
                            ? 'This course has enrollments or modules. Deactivate it to keep its records.'
                            : 'Could not confirm this change. Refresh the course list before trying again.';
                        confirm.disabled = cancel.disabled = false;
                        return;
                    }
                    popup.close();
                    if (!card.isConnected) return;
                    if (deleting) {
                        courses.splice(courses.indexOf(course),1);
                        card.remove();
                        notice.textContent = 'Course deleted: ' + heading.textContent;
                        notice.tabIndex = -1;
                        notice.focus();
                    } else {
                        Object.assign(course,saved);
                        syncCard();
                        notice.textContent = (editing ? 'Course updated: ' : course.is_active
                            ? 'Course activated: ' : 'Course deactivated: ') + heading.textContent;
                    }
                    refreshCourseDirectory();
                };
                popup.showModal();
                (editing ? title : cancel).focus();
            }
        }
        function renderCourse(course, first = false) {
            const card = document.createElement('article');
            card.className = 'module-card';
            if (first) cards.prepend(card);
            else cards.append(card);
            const heading = line(card, 'h3', course.title || 'Course ' + course.id);
            const description = line(card, 'p', course.description || '');
            if (teacher) {
                const rows = roster.filter(row => row.course_id === course.id);
                const count = line(card, 'strong', '');
                attachCourseActions(card, course, heading, description, count);
                for (const row of rows) line(card, 'p', (students.find(p=>p.user_id===row.student_id)?.user_name || 'Student') + ' · ' + (row.status || 'Pending'));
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
            const panel = byId('students-panel');
            const enrollment = byId('student-form');
            const options = byId('course-options');
            const result = byId('student-result');
            const studentError = byId('student-error');
            const save = enrollment.querySelector('button');
            const email = byId('student-email');
            const fullName = byId('student-name');
            function drawOptions() {
                options.replaceChildren();
                if (!courses.length) line(options,'p','Create a course first using New Course.');
                for (const c of courses) {
                    const label = line(options,'label','');
                    const box = line(label,'input','');
                    box.type = 'checkbox';
                    box.value = c.id;
                    line(label,'span',(c.title || 'Course '+c.id)+(c.is_active ? '' : ' (inactive)'));
                }
            }
            const directory = byId('student-directory');
            const updateNotice = document.createElement('p');
            updateNotice.setAttribute('role','status');
            updateNotice.tabIndex = -1;
            directory.before(updateNotice);
            const statuses = {active:'Active', pending:'Pending', inactive:'Inactive', completed:'Completed'};
            async function viewProgress(student, row, course) {
                const dialog = line(area,'dialog','');
                dialog.className = 'roster-dialog';
                dialog.setAttribute('aria-label','Course progress');
                const form = line(dialog,'form','');
                form.method = 'dialog';
                const top = line(form,'div','');
                top.className = 'roster-actions';
                line(top,'h2','Course progress');
                line(top,'button','Close');
                line(form,'strong',(student.user_name || student.email) + ' · ' + course);
                if (row.status !== 'active' || !courses.find(c => c.id === row.course_id)?.is_active)
                    line(form,'p','This enrollment or course is inactive. Progress is excluded from the student dashboard.');
                const summary = line(form,'div','Loading progress…');
                summary.setAttribute('role','status');
                dialog.onclose = () => dialog.remove();
                dialog.showModal();
                try {
                    const {data} = await db.rpc('instructor_progress',{
                        p_course:row.course_id, p_student:student.user_id
                    }).throwOnError();
                    if (!dialog.open) return;
                    if (!data.length) {
                        summary.textContent = 'No active lessons available.';
                        return;
                    }
                    const done = data.filter(l => l.completed).length;
                    const tasks = data.flatMap(l => l.assignments);
                    const sent = tasks.filter(a => a.submitted).length;
                    const pct = Math.floor(100 * done / data.length);
                    summary.replaceChildren();
                    line(summary,'strong',pct + '% Completed · ' + done + '/' + data.length + ' lessons');
                    const bar = line(summary,'div','');
                    bar.className = 'progress-bar-bg';
                    line(bar,'div','').className = 'progress-bar-fill';
                    bar.firstChild.style.width = pct + '%';
                    line(summary,'p','Assignments · ' + sent + ' submitted · ' + (tasks.length - sent) + ' pending');
                    let lastModule;
                    for (const lesson of data) {
                        if (lastModule !== lesson.module_name) {
                            line(form,'h3',lesson.module_name || 'Module');
                            lastModule = lesson.module_name;
                        }
                        const block = line(form,'div','');
                        const title = line(block,'div','');
                        title.className = 'enrollment-row';
                        line(title,'span',lesson.lesson_name || 'Lesson');
                        const badge = line(title,'span',lesson.completed ? 'Completed' : 'Pending');
                        badge.className = 'enrollment-status';
                        badge.dataset.status = lesson.completed ? 'active' : 'pending';
                        if (!lesson.assignments.length)
                            line(block,'p',lesson.completed ? 'Marked as completed by the student.' : 'No assignments. Waiting for the student to mark this lesson as completed.');
                        for (const task of lesson.assignments)
                            line(block,'p',(task.submitted ? 'Submitted' : 'Pending') + ' · ' + (task.title || 'Assignment'));
                    }
                } catch {
                    summary.textContent = 'Unable to load progress. Close and reopen to retry.';
                }
            }

            function manageStudent(student, row, course, action) {
                const editing = action === 'edit';
                const removing = action === 'remove';
                const dialog = line(area,'dialog','');
                dialog.className = 'roster-dialog';
                const form = line(dialog,'form','');
                const heading = line(form,'h2',editing ? 'Edit student' : removing ? 'Remove from course?' : 'Change enrollment status');
                heading.id = 'roster-dialog-title';
                dialog.setAttribute('aria-labelledby',heading.id);
                const name = student.user_name || student.email;
                line(form,'strong',editing ? 'Sign-in email: ' + student.email : name + ' · ' + course);
                let nameField, contactField, statusField, accessField, levelField;
                if (editing) {
                    nameField = line(line(form,'label','Full name'),'input','');
                    nameField.required = true;
                    nameField.maxLength = 150;
                    nameField.value = student.user_name || '';
                    contactField = line(line(form,'label','Contact email (optional)'),'input','');
                    contactField.type = 'email';
                    contactField.maxLength = 254;
                    contactField.value = student.contact_email || '';
                    contactField.placeholder = student.email;
                    levelField = line(line(form,'label','TOEFL ITP level'),'select','');
                    const levels = ['Not assessed','A1 Basic','A1 Elementar','B1 Intermediate','B2 Post intermediate','C1 Advanced','C2 Proficient'];
                    for (const label of levels) line(levelField,'option',label).value = label === 'Not assessed' ? '' : label;
                    const saved = student.toefl_itp_level;
                    if (saved && !levels.includes(saved)) {
                        const legacy = line(levelField,'option',saved + ' (previous value)');
                        legacy.value = saved;
                        legacy.disabled = true;
                    }
                    levelField.value = saved === 'Not assessed' ? '' : saved || '';
                    accessField = line(line(form,'label','Portal access'),'select','');
                    line(accessField,'option','Active').value = 'active';
                    line(accessField,'option','Inactive').value = 'inactive';
                    accessField.value = student.portal_enabled ? 'active' : 'inactive';
                    line(form,'p','Inactive blocks access to all courses. The account, enrollments, submissions and feedback are preserved.');
                    line(form,'p','These details apply across courses. The sign-in email and password will stay the same.');
                } else if (removing) {
                    line(form,'p','This removes only this enrollment. The account, other courses, submissions and feedback will be kept.');
                } else {
                    statusField = line(line(form,'label','Enrollment status'),'select','');
                    for (const [key,label] of Object.entries(statuses)) line(statusField,'option',label).value = key;
                    statusField.value = row.status;
                    statusField.required = true;
                    line(form,'p','Only active enrollments grant access to published courses.');
                }
                const error = line(form,'p','');
                error.setAttribute('role','alert');
                const controls = line(form,'div','');
                controls.className = 'roster-actions';
                const cancel = line(controls,'button','Cancel');
                cancel.type = 'button';
                cancel.onclick = () => dialog.close();
                const confirm = line(controls,'button',removing ? 'Remove enrollment' : 'Save changes');
                confirm.type = 'submit';
                confirm.className = removing ? 'danger' : 'course-primary';
                dialog.onclose = () => dialog.remove();
                dialog.oncancel = e => { if (confirm.disabled) e.preventDefault(); };
                form.onsubmit = async e => {
                    e.preventDefault();
                    if (confirm.disabled) return;
                    if (editing && !nameField.value.trim()) {
                        error.textContent = 'Enter a full name.';
                        return;
                    }
                    if (statusField && statusField.value === row.status) { dialog.close(); return; }
                    let query;
                    if (editing) {
                        query = db.from('users').update({
                            user_name:nameField.value.trim(),
                            toefl_itp_level:levelField.value.trim() || null,
                            portal_enabled:accessField.value === 'active',
                            contact_email:contactField.value.trim() || null
                        }).eq('id',student.id).eq('user_id',student.user_id).eq('portal_enabled',student.portal_enabled);
                    } else {
                        const table = db.from('enrollments');
                        query = (removing ? table.delete() : table.update({status:statusField.value}))
                            .eq('id',row.id).eq('course_id',row.course_id).eq('student_id',student.user_id);
                        query = row.status == null ? query.is('status',null) : query.eq('status',row.status);
                    }
                    error.textContent = '';
                    confirm.disabled = cancel.disabled = true;
                    try {
                        await query.select('id').single().throwOnError();
                    } catch {
                        error.textContent = 'Could not confirm the change. Refresh the list and check your permissions.';
                        confirm.disabled = cancel.disabled = false;
                        return;
                    }
                    dialog.close();
                    updateNotice.textContent = editing ? 'Student profile updated.' : removing
                        ? name + ' removed from ' + course + '.'
                        : course + ' · ' + name + ' · ' + statuses[statusField.value];
                    try {
                        await refreshStudents();
                    } catch {
                        updateNotice.textContent += ' Sign in again to refresh the list.';
                    }
                    updateNotice.focus();
                };
                dialog.showModal();
                if (removing) cancel.focus();
            }
            async function refreshStudents() {
                await loadRoster();
                drawDirectory();
                cards.replaceChildren();
                for (const c of courses) renderCourse(c);
            }
            function drawDirectory() {
                directory.replaceChildren();
                if (!students.length) line(directory,'p','No students enrolled yet.');
                for (const student of students) {
                    const item = line(directory,'article','');
                    const header = line(item,'div','');
                    header.className = 'roster-heading';
                    line(header,'strong',student.user_name || 'Student');
                    const access = line(header,'span',student.portal_enabled ? 'Portal active' : 'Portal inactive');
                    access.className = 'enrollment-status';
                    access.dataset.status = student.portal_enabled ? 'active' : 'inactive';
                    line(header,'button','Edit student').onclick = () => manageStudent(student,null,null,'edit');
                    line(item,'p',student.email);
                    if (student.contact_email) line(item,'p','Contact: '+student.contact_email);
                    for (const row of roster.filter(r => r.student_id === student.user_id)) {
                        const course = courses.find(c => c.id === row.course_id)?.title || 'Course '+row.course_id;
                        const entry = line(item,'div','');
                        entry.className = 'enrollment-row';
                        line(entry,'span',course);
                        const badge = line(entry,'span',statuses[row.status] || 'Unknown');
                        badge.className = 'enrollment-status';
                        badge.dataset.status = row.status;
                        line(entry,'button','View progress').onclick = () => viewProgress(student,row,course);
                        line(entry,'button','Change status').onclick = () => manageStudent(student,row,course,'status');
                        const remove = line(entry,'button','Remove from course');
                        remove.className = 'remove-course';
                        remove.onclick = () => manageStudent(student,row,course,'remove');
                    }
                    const add = line(item,'button','Enroll in another course');
                    add.onclick = () => {
                        if (save.disabled) return;
                        enrollment.reset();
                        email.value = student.email;
                        fullName.value = student.user_name;
                        studentError.textContent = '';
                        email.focus();
                    };
                }
            }
            function showResult(invite, address, delivery) {
                result.replaceChildren();
                result.hidden = false;
                line(result,'strong','Enrollment saved for '+address+'.');
                if (invite) {
                    line(result,'p','Automatic email was unavailable. Copy this one-time activation link now and send it privately to the student.');
                    const link = line(result,'input','');
                    link.readOnly = true;
                    link.setAttribute('aria-label','Private activation link');
                    link.value = new URL('portalaluno.html#invite='+encodeURIComponent(invite),location.href).href;
                    const copy = line(result,'button','Copy invitation link');
                    copy.className = 'course-primary';
                    copy.onclick = async () => {
                        link.select();
                        try { await navigator.clipboard.writeText(link.value); copy.textContent = 'Copied'; }
                        catch { copy.textContent = 'Press Ctrl+C to copy'; }
                    };
                    const done = line(result,'button','Done');
                    done.onclick = () => {
                        result.replaceChildren();
                        result.hidden = true;
                        save.disabled = false;
                    };
                } else if (delivery === 'email') {
                    line(result,'p','Invitation submitted by email. The student can use the link to set a password.');
                } else line(result,'p','The existing student can sign in with their current password.');
                result.focus();
            }
            refreshCourseDirectory = () => {
                const selected = new Set(Array.from(options.querySelectorAll(':checked'), input => input.value));
                drawOptions();
                for (const input of options.querySelectorAll('input')) input.checked = selected.has(input.value);
                drawDirectory();
            };
            refreshCourseDirectory();
            enrollment.onsubmit = async e => {
                e.preventDefault();
                if (save.disabled) return;
                studentError.textContent = '';
                const selected = Array.from(options.querySelectorAll(':checked'),el=>Number(el.value));
                if (!selected.length) {
                    studentError.textContent = 'Select at least one course.';
                    return;
                }
                const address = email.value.trim().toLowerCase();
                save.disabled = true;
                save.textContent = 'Saving…';
                let saved = false;
                try {
                    const {data,error} = await db.functions.invoke('portal-enroll',{
                        body:{name:fullName.value.trim(),email:address,courses:selected}
                    });
                    if (error) {
                        const details = await error.context?.json?.().catch(()=>null);
                        studentError.textContent = details?.error || 'Unable to confirm enrollment. Check your connection and try again.';
                        return;
                    }
                    if (!enrollment.isConnected) return;
                    saved = true;
                    enrollment.reset();
                    showResult(data.invite,address,data.delivery);
                    await refreshStudents();
                } catch {
                    studentError.textContent = saved ? 'Saved. Sign in again to refresh the roster.' : 'Unable to confirm enrollment. Check the roster before retrying.';
                } finally {
                    save.disabled = !!result.querySelector('input');
                    save.textContent = 'Save enrollment';
                }
            };
            const tabs = [byId('course-tab'), byId('students-tab')];
            function showEditor(editing) {
                panel.hidden = editing !== 2;
                list.hidden = !!editing;
                editor.hidden = editing !== true;
                tabs.forEach((tab, i) => {
                    const current = i === (editing === 2 ? 1 : 0);
                    tab.classList.toggle('active', current);
                    if (current) tab.setAttribute('aria-current','page');
                    else tab.removeAttribute('aria-current');
                });
                window.scrollTo(0,0);
                if (editing === true) title.focus();
            }
            tabs[1].onclick = () => showEditor(2);
            tabs[0].onclick = () => showEditor(false);
            open.onclick = () => showEditor(true);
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
                    courses.unshift(data);
                    drawOptions();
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
            const views = [[byId('link-dashboard'), overview], [byId('link-modules'), list]];
            let request = 0;
            async function refreshMetrics() {
                if (!overview.isConnected || overview.classList.contains('hidden')) return;
                const current = ++request;
                const progress = overview.querySelector('.metric-card small');
                const [assignments, level] = overview.querySelectorAll('.metric-card span');
                const fill = overview.querySelector('.progress-bar-fill');
                try {
                    const {data, error} = await db.rpc('student_dashboard').single();
                    if (current !== request || !overview.isConnected) return;
                    if (error || !data) throw error;
                    const {lessons_done, lessons_total, tasks_done, tasks_total, level_label} = data;
                    const percent = lessons_total ? Math.floor(100 * lessons_done / lessons_total) : 0;
                    fill.style.width = percent + '%';
                    progress.textContent = lessons_total
                        ? percent + '% Completed · ' + lessons_done + '/' + lessons_total + ' lessons'
                        : 'No lessons yet';
                    progress.title = 'Submit all assignments or mark lessons without assignments as completed.';
                    assignments.textContent = tasks_done + '/' + tasks_total + ' assignments';
                    level.textContent = level_label || 'Not assessed';
                } catch {
                    if (current !== request) return;
                    fill.style.width = '0%';
                    progress.textContent = assignments.textContent = level.textContent = 'Temporarily unavailable';
                }
            }
            function showView(selected) {
                for (const [link, panel] of views) {
                    const current = panel === selected;
                    panel.classList.toggle('hidden', !current);
                    link.classList.toggle('active', current);
                    if (current) link.setAttribute('aria-current', 'page');
                    else link.removeAttribute('aria-current');
                }
                main.scrollTop = 0;
                if (selected === overview) refreshMetrics();
            }
            for (const [link, panel] of views) {
                link.setAttribute('aria-controls', panel.id);
                link.onclick = event => {
                    event.preventDefault();
                    showView(panel);
                };
            }
            watchAccess(user, refreshMetrics);
            showView(overview);
        }
        passwordSettings(user);
        login.classList.add('hidden');
        area.classList.remove('hidden');

        return true;
    }
    submit.disabled = false;
    form.addEventListener('submit', async () => {
        if (submit.disabled) return;
        submit.disabled = true;
        if (!byId('pass')) {
            message.textContent = 'Requesting a reset link…';
            try { await requestReset(); } finally { submit.disabled = false; }
            return;
        }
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
        } catch (error) {
            reset();
            message.textContent = error.message === blockedMessage ? blockedMessage : 'Unable to load your portal. Please try again.';
            await db.auth.signOut({scope:'local'}).catch(() => {});
        } finally {
            byId('pass').value = '';
            submit.disabled = false;
        }
    });
}
start().catch(() => { message.textContent = 'Unable to connect. Reload the page to try again.'; });
