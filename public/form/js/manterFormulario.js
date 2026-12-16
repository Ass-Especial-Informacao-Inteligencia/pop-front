import { escapeHtml } from '../../js/escapeHtml.js';
import { mostrarMensagem, anunciarSr } from "../../js/geraNotificacao.js";
import { api } from '../../js/api.js';
import { initCustomSelect } from '../../js/components/customSelect.js';
import {
    changeQuestionType,
    addAlternative,
    removeQuestion,
    moveQuestion,
    renumberPositions,
} from './manterQuestaoAlternativa.js';
let isRequestInProgress = false; // Variável de controle

// Esconde apenas os campos, sem removê-los ou desabilitá-los: os valores continuam disponíveis para salvar.
export function setQuestionExpanded(questionCard, expanded) {
  const details = questionCard.querySelector('.question-details');
  const toggle = questionCard.querySelector('.question-toggle');
  if (!details || !toggle) return;
  if (!expanded && details.contains(document.activeElement)) toggle.focus();
  details.hidden = !expanded;
  toggle.setAttribute('aria-expanded', String(expanded));
  toggle.textContent = expanded ? 'Recolher' : 'Expandir';
}

// Usa a mesma estrutura nas questões novas, carregadas e copiadas; o botão fica fora da alça de arrastar.
export function initQuestionDisclosure(questionCard, expanded = false) {
  if (questionCard.querySelector('.question-toggle')) return;
  const body = questionCard.querySelector('.card-body');
  const header = body.firstElementChild;
  const title = header.querySelector('.card-title');
  const input = questionCard.querySelector('.question-body');
  const details = document.createElement('div');
  details.id = `${body.id}-details`;
  details.className = 'question-details';
  while (header.nextSibling) details.appendChild(header.nextSibling);
  body.appendChild(details);

  const heading = document.createElement('div');
  heading.className = 'question-heading';
  header.insertBefore(heading, title);
  heading.appendChild(title);
  title.id = `${body.id}-heading`;
  const summary = document.createElement('p');
  summary.id = `${body.id}-summary`;
  summary.className = 'question-summary';
  heading.appendChild(summary);
  const updateSummary = () => { summary.textContent = input.value.trim() || 'Questão sem enunciado'; };
  input.addEventListener('input', updateSummary);
  updateSummary();

  header.classList.add('question-card-header');
  const actions = header.lastElementChild;
  actions.classList.add('question-card-actions');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'btn btn-light question-toggle';
  toggle.setAttribute('aria-controls', details.id);
  toggle.setAttribute('aria-describedby', `${title.id} ${summary.id}`);
  actions.insertBefore(toggle, actions.firstChild);
  toggle.addEventListener('click', () => setQuestionExpanded(questionCard, details.hidden));
  // A validação nativa precisa revelar o campo antes de o navegador tentar focá-lo.
  details.addEventListener('invalid', () => setQuestionExpanded(questionCard, true), true);

  if (expanded) {
    document.querySelectorAll('#questions-container .question-card').forEach((card) => {
      if (card !== questionCard) setQuestionExpanded(card, false);
    });
  }
  setQuestionExpanded(questionCard, expanded);
}

// Drag-and-drop das questões (SortableJS global, carregado no formAdmin.html).
// Idempotente: só cria a instância uma vez; novos cards são cobertos pelo filtro draggable.
export function initQuestionSortable() {
  const container = document.getElementById('questions-container');
  if (!container || typeof Sortable === 'undefined' || container.sortableInstance) return;
  container.sortableInstance = Sortable.create(container, {
    draggable: '.question-card',
    handle: '.card-title', // arrasta pelo título — não conflita com inputs/botões do card
    // A transição mais lenta facilita acompanhar a posição final de cada questão.
    animation: 300,
    // Só troca ao entrar na metade central do card vizinho, evitando reordenar ao encostar nas bordas.
    swapThreshold: 0.5,
    // forceFallback: o clone que segue o cursor é um elemento real (fallbackClass) — CSS encolhe ele ao vivo.
    // No drag nativo o que segue é snapshot no dragstart, imune a CSS.
    forceFallback: true,
    fallbackClass: 'question-card-dragging', // clone flutuante (barra compacta)
    ghostClass: 'question-card-ghost', // slot tracejado na lista, de onde o card saiu
    // Toque: segurar 200ms antes de arrastar (rolar a página não arrasta); mouse continua instantâneo
    delay: 200,
    delayOnTouchOnly: true,
    touchStartThreshold: 5,
    // Auto-scroll: rola a página ao arrastar perto das bordas da tela
    scroll: true,
    scrollSensitivity: 60, // px da borda onde começa a rolar (padrão: 1)
    scrollSpeed: 12,
    bubbleScroll: true,
    // Em Chrome/Firefox o Sortable desliga o próprio auto-scroll para window e
    // confia no nativo do navegador (que não rola aqui) — força o ramo interno.
    forceAutoScrollFallback: true,
    onEnd: renumberPositions,
  });
}

function bindQuestionCardEvents(questionCard, questionId, { skipRemove = false } = {}) {
  questionCard.querySelector('.btn-move-up').addEventListener('click', () => moveQuestion(questionId, 'up'));
  questionCard.querySelector('.btn-move-down').addEventListener('click', () => moveQuestion(questionId, 'down'));
  questionCard.querySelector('.question-type-select').addEventListener('change', () => changeQuestionType(questionId));
  if (!skipRemove) {
    questionCard.querySelector('.remove-question-btn').addEventListener('click', () => removeQuestion(questionId));
  }
}

export function addQuestion() {
  if (isRequestInProgress) return; // Impede múltiplos cliques

  isRequestInProgress = true; // Marca a requisição como em andamento
  const questionId = `question-${Date.now()}`;
  const questionCard = document.createElement('div');
  questionCard.classList.add('card', 'question-card');
  questionCard.dataset.position = document.getElementById('questions-container').children.length; // Define a posição inicial
  questionCard.innerHTML = `
  <div class="card-body" id="${questionId}">
    <div class="d-flex justify-content-between align-items-center">
      <h2 class="card-title">Nova Questão</h2>
      <div>
<button type="button" class="btn btn-light btn-move-up" aria-label="Mover questão para cima">↑</button>
                <button type="button" class="btn btn-light btn-move-down" aria-label="Mover questão para baixo">↓</button>
      </div>
    </div>
    <div class="form-group">
      <label for="${questionId}-text">Texto da Questão</label>
      <input type="text" class="form-control question-body" id="${questionId}-text" placeholder="Digite o texto da questão">
    </div>
    <div class="form-group">
      <label for="${questionId}-type">Tipo de Questão</label>
      <select class="form-control question-type-select" id="${questionId}-type">
        <option value="Resposta Curta">Resposta Curta</option>
        <option value="Multipla Escolha">Múltipla Escolha</option>
        <option value="Unica Escolha">Única Escolha</option>
        <option value="Unica Escolha-Bairro">Única Escolha (bairros)</option>
        <option value="Unica Escolha-Ubs">Única Escolha (UBS)</option>
        <option value="Unica Escolha-Setor">Única Escolha (Bairros-Setor)</option>
      </select>
    </div>
    <div id="${questionId}-alternatives" class="form-group"></div>
    <button type="button" class="btn btn-danger remove-question-btn">Remover Questão</button>
  </div>
`;
  document.getElementById('questions-container').appendChild(questionCard);
  initCustomSelect(questionCard.querySelector('select.question-type-select'));
  bindQuestionCardEvents(questionCard, questionId);
  initQuestionDisclosure(questionCard, true);
  renumberPositions(); // numera o título e ajusta as setas ↑↓
  // Conteúdo inserido dinamicamente: anuncia para leitores de tela e move o foco
  // para o campo da questão nova (o browser já rola até ela).
  const posicaoNova = document.getElementById('questions-container').children.length;
  anunciarSr(`Questão ${posicaoNova} adicionada`);
  questionCard.querySelector('.question-body').focus();
  // Reabilita o botão após 1s (evita clique duplo enquanto DOM monta)
  setTimeout(() => {
    isRequestInProgress = false;
  }, 1000);
}

function displayFormQuestionsFromFetch(questions) {
    const questionsContainer = document.getElementById('questions-container');
    questionsContainer.innerHTML = '';
    
    questions.forEach((question, index) => {
        const questionId = `question-${index}`;
        const questionCard = document.createElement('div');
        questionCard.classList.add('card', 'question-card');
        questionCard.dataset.position = index;
        questionCard.innerHTML = `
          <div class="card-body" id="${questionId}" data-question-id="${question.id}">
              <div class="d-flex justify-content-between align-items-center">
                <h2 class="card-title">Questão ${index + 1}</h2>
                <div>
                  <button type="button" class="btn btn-light btn-move-up" aria-label="Mover questão para cima">↑</button>
                  <button type="button" class="btn btn-light btn-move-down" aria-label="Mover questão para baixo">↓</button>
                </div>
              </div>
              <div class="form-group">
                  <label for="${questionId}-text">Texto da Questão</label>
                  <input type="text" class="form-control question-body" id="${questionId}-text" placeholder="Digite o texto da questão" value="${escapeHtml(question.body)}" required>
              </div>
              <div class="form-group">
                  <label for="${questionId}-type">Tipo de Questão</label>
                  <select class="form-control question-type-select" id="${questionId}-type">
                      <option value="Resposta Curta" ${question.type === 'Resposta Curta' ? 'selected' : ''}>Resposta Curta</option>
                      <option value="Multipla Escolha" ${question.type === 'Multipla Escolha' ? 'selected' : ''}>Múltipla Escolha</option>
                      <option value="Unica Escolha" ${question.type === 'Unica Escolha' ? 'selected' : ''}>Única Escolha</option>
                      <option value="Unica Escolha-Bairro" ${question.type === 'Unica Escolha-Bairro' ? 'selected' : ''}>Única Escolha (Bairros)</option>
                      <option value="Unica Escolha-Ubs" ${question.type === 'Unica Escolha-Ubs' ? 'selected' : ''}>Única Escolha (UBS)</option>
                        <option value="Unica Escolha-Setor" ${question.type === 'Unica Escolha-Setor' ? 'selected' : ''}>Única Escolha (Bairros-Setor)</option>

                      </select>
              </div>
              <div id="${questionId}-alternatives" class="form-group overflow-auto"></div>
              <button type="button" class="remove-question-btn-fetch btn btn-danger">Remover Questão</button>
          </div>
      `;
        questionsContainer.appendChild(questionCard);
        initCustomSelect(questionCard.querySelector('select.question-type-select'));
        bindQuestionCardEvents(questionCard, questionId, { skipRemove: true });
  
        // Se a pergunta for de múltipla escolha ou única escolha, exiba as opções
        if (question.type === 'Multipla Escolha' || question.type === 'Unica Escolha' || question.type === 'Unica Escolha-Bairro' || question.type === 'Unica Escolha-Ubs' || question.type === 'Unica Escolha-Setor') {
            const addAlternativeButton = document.createElement('button');
            addAlternativeButton.type = 'button';
            addAlternativeButton.classList.add('btn', 'btn-secondary', 'add-alternative-btn', 'mt-2', 'mb-2');
            addAlternativeButton.innerText = 'Adicionar Alternativa';
            addAlternativeButton.onclick = () => addAlternative(questionId, question.type);
            document.getElementById(`${questionId}-alternatives`).appendChild(addAlternativeButton);
  
            (question.Options || []).forEach((option, i) => {
                const alternativeIdGerado = `${questionId}-alt-${i}`;
                const alternativeId = option.id;
                const alternativeContainer = document.createElement('div');
                alternativeContainer.classList.add('input-group', 'mb-2');
  
                alternativeContainer.innerHTML = `
                  <input type="${question.type === 'Multipla Escolha' ? 'checkbox' : 'radio'}" name="${questionId}-alternatives" id="${alternativeIdGerado}" class="mr-2" aria-label="Selecionar alternativa">
                  <label class="sr-only" for="${alternativeIdGerado}-text">Texto da alternativa</label>
                  <input type="text" id="${alternativeIdGerado}-text" data-idoption="${alternativeId}" class="form-control question-alternatives alternative-input" placeholder="Digite a alternativa" value="${escapeHtml(option.text)}">
                  <div class="input-group-append">
                      <button type="button" class="btn btn-danger btn-remove-alternative-fetch" data-alternative-id="${alternativeIdGerado}" aria-label="Remover alternativa">X</button>
                  </div>
              `;
                document.getElementById(`${questionId}-alternatives`).appendChild(alternativeContainer);
            });
        }
        initQuestionDisclosure(questionCard);
    });
    renumberPositions(); // numera títulos e deixa as setas ↑↓ desabilitadas nas pontas
}

// carrega perguntas já cadastradas
export async function fetchFormQuestions(formName) {
    try {
        const response = await api.get(`/getFullForm/${formName}`);
        if (!response.ok) {
            throw new Error('Failed to fetch form questions');
        }
        const formData = await response.json();
        
        const formTitle = document.getElementById('form-title');
        const formDescription = document.getElementById('form-description');

        formTitle.textContent = formData.title;
        formDescription.textContent = formData.description;
        
        displayFormQuestionsFromFetch(formData.Questions);
        initQuestionSortable();
        liberarEdicaoParaFormularioNovo(formData.created_at,formData.active,formData.expiry_date);
    } catch (error) {
        console.error('Error fetching form questions:', error);
    }
}

function liberarEdicaoParaFormularioNovo(dataCriacao, formActive, dataExpiracao) {
    const horarioDataAtual = new Date();
    const tempoParaEditarEmMinutos = 240; // 4 horas

    // Verifica se dataCriacao é válida
    let dateMaxEditForm = null;
    if (dataCriacao) {
        dateMaxEditForm = new Date(dataCriacao);
        dateMaxEditForm.setMinutes(dateMaxEditForm.getMinutes() + tempoParaEditarEmMinutos);
    }

    // Verifica se dataExpiracao é válida
    let dateExpiryForm = null;
    if (dataExpiracao) {
        dateExpiryForm = new Date(dataExpiracao);
    }

    // não permite edição de forms ativos com criação a mais de 4 horas (tempoParaEditarEmMinutos)
    if (formActive && dateMaxEditForm && horarioDataAtual > dateMaxEditForm) {
        desativaBotoesForm(formActive);
        mostrarMensagem('Formulários Ativos não podem ser Editados! Arquive o formulário caso queira editar!', 'info', 6);
    } 

    // não permite editar forms finalizados se dataExpiryForm for válida
    if (!formActive && dateExpiryForm && horarioDataAtual > dateExpiryForm) {
        desativaBotoesForm(!formActive);
        mostrarMensagem('Formulários Finalizados não podem ser Editados! Arquive o formulário caso queira editar!','info',6);
    }
}

function desativaBotoesForm(formActive) {
    const formulario = document.getElementById('formulario');
    const btnExternos = document.querySelectorAll('#btnSalvarForm,#btnEditarTituloDescricao,#btnAddQuestionForm,#btnRecycleQuestionForm');
    const elements = formulario.querySelectorAll('button, input, select');

    // Mesmo sem permissão para editar, é possível expandir as questões para consultar os campos.
    elements.forEach(el => { if (!el.classList.contains('question-toggle')) el.disabled = formActive; });
    btnExternos.forEach(el => el.disabled=formActive);

    // Mesma regra das setas: se a edição está bloqueada, o arrasto também fica
    const questionsContainer = document.getElementById('questions-container');
    questionsContainer?.sortableInstance?.option('disabled', formActive);
    questionsContainer?.classList.toggle('sortable-disabled', formActive);
}

