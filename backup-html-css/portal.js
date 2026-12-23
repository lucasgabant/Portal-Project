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
        const {data: profile} = await db.from('users').select('user_name,role')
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
        line(main, 'h1', 'Welcome, ' + name);
        const list = document.createElement('section');
        main.append(list);
        line(list, 'h2', teacher ? 'My courses and enrollments' : 'My courses');
        if (!courses.length) line(list, 'p', teacher ? 'No courses assigned.' : 'No active enrollments.');
        for (const course of courses) {
            const card = document.createElement('article');
            card.className = 'module-card';
            list.append(card);
            line(card, 'h3', course.title || 'Course ' + course.id);
            line(card, 'p', course.description || '');
            if (teacher) {
                const rows = roster.filter(row => row.course_id === course.id);
                line(card, 'strong', (course.is_active ? 'Active' : 'Inactive') + ' · Enrollments: ' + rows.length);
                for (const row of rows) line(card, 'p', (row.student_id || 'Unassigned') + ' · ' + (row.status || 'Pending'));
            }
        }
        if (!teacher) {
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
