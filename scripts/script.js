// Seleciona o botão de alternar tema pelo ID "botao-tema"
const botaoTema = document.getElementById('botao-tema');
const iconeTema = botaoTema.querySelector('i');

// 1. Verifica se o usuário já possui uma preferência salva no navegador
const temaSalvo = localStorage.getItem('theme');

// Se o tema salvo for escuro, aplica a classe .dark-mode e muda o ícone para Sol
if (temaSalvo === 'dark') {
    document.body.classList.add('dark-mode');
    iconeTema.classList.remove('fa-moon');
    iconeTema.classList.add('fa-sun');
}

// 2. Evento de clique para alternar o tema
botaoTema.addEventListener('click', (event) => {
    event.preventDefault(); // Impede que o link recarregue a página (href="#")

    // Alterna a classe .dark-mode na tag <body>
    document.body.classList.toggle('dark-mode');

    // Verifica se o modo escuro está ativo após o clique
    const ehModoEscuro = document.body.classList.contains('dark-mode');

    if (ehModoEscuro) {
        // Altera o ícone para SOL e salva a preferência
        iconeTema.classList.remove('fa-moon');
        iconeTema.classList.add('fa-sun');
        localStorage.setItem('theme', 'dark');
    } else {
        // Altera o ícone para LUA e salva a preferência
        iconeTema.classList.remove('fa-sun');
        iconeTema.classList.add('fa-moon');
        localStorage.setItem('theme', 'light');
    }
});