// Base de dados simulada para validação no Front-End
const USERS_DB = [
    {
        email: "aluno@teachergiu.com",
        pass: "123456",
        name: "Fulano de Tal",
        role: "student"
    },
    {
        email: "giu@teachergiu.com",
        pass: "123456",
        name: "Giulia Bittencourt",
        role: "teacher"
    }
];

document.addEventListener("DOMContentLoaded", () => {
    // Identifica em qual página o usuário está no momento
    const currentPage = window.location.pathname.split("/").pop();
    
    // Verifica sessão ativa
    const sessionUser = lerSessao();

    function lerSessao() {
    try {
        const valor = localStorage.getItem("user_session");
        if (!valor) return null;

        const user = JSON.parse(valor);

        const valido =
            user !== null &&
            typeof user === "object" &&
            typeof user.name === "string" &&
            user.name.trim().length > 0 &&
            typeof user.email === "string" &&
            ["student", "teacher"].includes(user.role);

        if (!valido) {
            localStorage.removeItem("user_session");
            return null;
        }

        return user;
    } catch {
        try {
            localStorage.removeItem("user_session");
        } catch {
            // O navegador também pode bloquear o armazenamento.
        }

        return null;
    }
}

    if (sessionUser) {
        validarAcessoPagina(sessionUser, currentPage);
    } else {
        exibirTelaLogin();
    }

    // Inicializar manipuladores de eventos
    configurarFormularioLogin();
    configurarLogout();
    configurarNavegacaoAbas();
});

// 1. Controle de Login e Redirecionamento
function configurarFormularioLogin() {
    const formLogin = document.getElementById("form-login");
    if (!formLogin) return;

    formLogin.addEventListener("submit", (e) => {
        e.preventDefault();

        // Correção de seletor: no HTML do professor o label compartilha o ID 'pass'
        const emailInput = document.getElementById("email").value;
        const passInput = formLogin.querySelector("input[type='password']").value;

        // Autenticação
        const user = USERS_DB.find(u => u.email === emailInput && u.pass === passInput);

        if (user) {
            // Salva a sessão no navegador
            localStorage.setItem("user_session", JSON.stringify(user));

            // Redireciona com base no perfil (Role)
            if (user.role === "student") {
                window.location.href = "portalaluno.html";
            } else if (user.role === "teacher") {
                window.location.href = "portalprof.html";
            }
        } else {
            alert("E-mail ou senha incorretos.");
        }
    });
}

// 2. Proteção de Rotas (Guarda de Acesso)
function validarAcessoPagina(user, currentPage) {
    const isAlunoPage = currentPage.includes("portalaluno.html");
    const isProfPage = currentPage.includes("portalprof.html");

    // Impede o aluno de acessar a página do professor via URL
    if (isAlunoPage && user.role !== "student") {
        alert("Acesso negado. Redirecionando para o painel administrativo.");
        window.location.href = "portalprof.html";
        return;
    }

    // Impede o professor de acessar a página do aluno via URL
    if (isProfPage && user.role !== "teacher") {
        alert("Acesso negado. Redirecionando para o portal do aluno.");
        window.location.href = "portalaluno.html";
        return;
    }

    // Oculta tela de login e exibe o sistema
    exibirAreaRestrita(user);
}

// 3. Exibição e Inicialização dos Dados do Usuário
function exibirAreaRestrita(user) {
    const telaLogin = document.getElementById("tela-login");
    const restrictArea = document.getElementById("restrict-area");

    if (telaLogin) telaLogin.classList.add("hidden");
    if (restrictArea) restrictArea.classList.remove("hidden");

    // Preenche informações do usuário na barra lateral (se existirem na tela)
    const userNameElem = document.getElementById("user-name");
    const userRoleElem = document.getElementById("user-role");
    const userAvatarElem = document.getElementById("user-avatar");

    if (userNameElem) userNameElem.textContent = user.name;
    if (userRoleElem) userRoleElem.textContent = user.role === "teacher" ? "Teacher / Admin" : "Student";
    if (userAvatarElem) userAvatarElem.textContent = user.name.charAt(0).toUpperCase();
}

function exibirTelaLogin() {
    const telaLogin = document.getElementById("tela-login");
    const restrictArea = document.getElementById("restrict-area");

    if (telaLogin) telaLogin.classList.remove("hidden");
    if (restrictArea) restrictArea.classList.add("hidden");
}

// 4. Encerrar Sessão (Logout)
function configurarLogout() {
    const btnLogout = document.getElementById("btn-logout");
    if (btnLogout) {
        btnLogout.addEventListener("click", () => {
            localStorage.removeItem("user_session");
            location.reload();
        });
    }
}

// 5. Navegação por Abas (Exclusivo da visão do aluno)
function configurarNavegacaoAbas() {
    const abas = [
        {
            link: document.getElementById("link-dashboard"),
            painel: document.getElementById("aba-dashboard")
        },
        {
            link: document.getElementById("link-modules"),
            painel: document.getElementById("aba-modules")
        }
    ];

    if (abas.some(aba => !aba.link || !aba.painel)) return;

    function selecionarAba(indice) {
        abas.forEach((aba, i) => {
            const selecionada = i === indice;

            aba.link.classList.toggle("active", selecionada);
            aba.painel.classList.toggle("hidden", !selecionada);

            if (selecionada) {
                aba.link.setAttribute("aria-current", "page");
            } else {
                aba.link.removeAttribute("aria-current");
            }
        });
    }

    abas.forEach((aba, indice) => {
        aba.link.addEventListener("click", event => {
            event.preventDefault();
            selecionarAba(indice);
        });
    });

    selecionarAba(0);
}