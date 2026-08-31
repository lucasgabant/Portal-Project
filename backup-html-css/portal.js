document.addEventListener('DOMContentLoaded', () => {
    // 1. BASE DE DADOS DE TESTE
    const usuariosCadastrados = [
        {
            email: "aluno@email.com",
            senha: "123",
            perfil: "aluno",
            nome: "Mariana Silva"
        },
        {
            email: "professora@email.com",
            senha: "123",
            perfil: "professor",
            nome: "Teacher Giulia"
        }
    ];

    // Elementos principais
    const telaLogin = document.getElementById('tela-login');
    const areaRestrita = document.getElementById('restrict-area');
    const formLogin = document.getElementById('form-login');
    const btnLogout = document.getElementById('btn-logout');

    // Elementos de perfil
    const userNameText = document.getElementById('user-name');
    const userRoleText = document.getElementById('user-role');
    const userAvatar = document.getElementById('user-avatar');

    // Abas do Menu
    const linkDashboard = document.getElementById('link-dashboard');
    const linkModulos = document.getElementById('link-modules');
    const linkAdminAlunos = document.getElementById('link-admin-alunos');
    const linkAdminConteudo = document.getElementById('link-admin-conteudo');

    // Seções / Conteúdos
    const abaDashboard = document.getElementById('aba-dashboard');
    const abaModulos = document.getElementById('aba-modules');
    const abaAdminAlunos = document.getElementById('aba-admin-alunos');

    // Identifica qual página o usuário está acessando
    const isStudentPage = window.location.pathname.includes('portalaluno') || !!abaDashboard;

    // 2. FUNÇÃO DE TROCA DE ABAS
    function ativarAba(linkClicado, secaoParaExibir) {
        // Esconde todas as seções
        [abaDashboard, abaModulos, abaAdminAlunos].forEach(secao => {
            if (secao) secao.classList.add('hidden');
        });

        // Remove classe 'active' de todos os links
        [linkDashboard, linkModulos, linkAdminAlunos, linkAdminConteudo].forEach(link => {
            if (link) link.classList.remove('active');
        });

        // Exibe a seção desejada e ativa o link
        if (secaoParaExibir) secaoParaExibir.classList.remove('hidden');
        if (linkClicado) linkClicado.classList.add('active');
    }

    // Eventos de clique no Menu
    if (linkDashboard) {
        linkDashboard.addEventListener('click', (e) => {
            e.preventDefault();
            ativarAba(linkDashboard, abaDashboard);
        });
    }

    if (linkModulos) {
        linkModulos.addEventListener('click', (e) => {
            e.preventDefault();
            ativarAba(linkModulos, abaModulos);
        });
    }

    if (linkAdminAlunos) {
        linkAdminAlunos.addEventListener('click', (e) => {
            e.preventDefault();
            ativarAba(linkAdminAlunos, abaAdminAlunos);
        });
    }

    // 3. LOGICA DE SUBMIT DO LOGIN
    if (formLogin) {
        formLogin.addEventListener('submit', (event) => {
            event.preventDefault();

            const emailDigitado = document.getElementById('email').value.trim();
            const senhaDigitada = document.getElementById('senha').value.trim();
            const perfilSelecionado = document.getElementById('perfil').value;

            // Define o perfil esperado baseado no portal aberto
            const perfilEsperado = isStudentPage ? 'aluno' : 'professor';

            // Busca o usuário correspondente
            const usuarioValido = usuariosCadastrados.find(user => 
                user.email.toLowerCase() === emailDigitado.toLowerCase() &&
                user.senha === senhaDigitada &&
                user.perfil === perfilSelecionado
            );

            if (usuarioValido) {
                // Transição de telas
                telaLogin.style.display = 'none';
                if (areaRestrita) areaRestrita.classList.remove('hidden');

                // Dados da Interface
                if (userNameText) userNameText.innerText = usuarioValido.nome;
                if (userAvatar) userAvatar.innerText = usuarioValido.nome.charAt(0).toUpperCase();
                if (userRoleText) userRoleText.innerText = isStudentPage ? "Student" : "Teacher (Admin)";

                // Se a página for de aluno, garante que inicia no Dashboard
                if (isStudentPage) {
                    ativarAba(linkDashboard, abaDashboard);
                }

                formLogin.reset();

            } else {
                alert(`⚠️ E-mail ou senha incorretos para o acesso de ${isStudentPage ? 'Aluno' : 'Professor'}!`);
            }
        });
    }

    // 4. LOGOUT
    if (btnLogout) {
        btnLogout.addEventListener('click', () => {
            areaRestrita.classList.add('hidden');
            telaLogin.style.display = 'flex';
        });
    }
});