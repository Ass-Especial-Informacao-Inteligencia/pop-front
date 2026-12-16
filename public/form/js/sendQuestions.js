import { appPath } from '../../js/appPath.js';
import { getCookie, api } from '../../js/api.js'; // cliente API centralizado
import { mostrarMensagem } from '../../js/geraNotificacao.js';
import { setQuestionExpanded } from './manterFormulario.js';

export async function captureAndSendQuestions() {
    const questionsData = [];
    const questionCards = document.querySelectorAll('.question-card');
    let invalidCard;

    questionCards.forEach((questionCard) => {
        // Garantir que a posição esteja atualizada
        const questionId = questionCard.querySelector('.card-body')?.getAttribute('data-question-id');
        const questionBody = questionCard.querySelector('.question-body')?.value.trim().replace(/[`"\'´‘’“”‛›«»]/g, '');
        let questionType = questionCard.querySelector('.question-type-select')?.value.trim();
        const position = questionCard.dataset.position;
        //Condicional para alterar o tipo de questionType para Unica Escolha
        if (questionType ==='Unica Escolha-Bairro' || questionType === 'Unica Escolha-Ubs' || questionType === 'Unica Escolha-Setor') {
            questionType = 'Unica Escolha'
        }

        // Validar dados obrigatórios
        if (!questionBody || !questionType) {
            invalidCard ??= questionCard;
            return;
        }

        const options = [];
        if (questionType === 'Multipla Escolha' || questionType === 'Unica Escolha') {
            const optionInputs = questionCard.querySelectorAll('.question-alternatives');
            for (const input of optionInputs) {
                const idOption = input.dataset.idoption;
                const optionValue = input.value.trim();
                if (optionValue) {
                    options.push({ text: optionValue, id: idOption });
                }
            }
        }
        const questionData = {
            questionId,
            questionBody,
            questionType,
            options,
            position,
        };
        questionsData.push(questionData);
    });

    // Não ignora questões incompletas silenciosamente; revela a primeira para correção antes de enviar.
    if (invalidCard) {
        setQuestionExpanded(invalidCard, true);
        const input = invalidCard.querySelector('.question-body');
        const type = invalidCard.querySelector('.custom-select-trigger, .question-type-select');
        const field = input?.value.trim().replace(/[`"\'´‘’“”‛›«»]/g, '') ? type : input;
        field?.focus();
        mostrarMensagem('Preencha o enunciado e o tipo de todas as questões antes de salvar.', 'danger', 5);
        return;
    }

    const title = getCookie('form');
    if (!title) {
        mostrarMensagem('Título do formulário não encontrado.', 'danger', 5);
        return;
    }

    try {
        const response = await api.post(`/forms/link/${title}/questions`, { allQuestionsData: questionsData });

        if (!response.ok) {
            throw new Error(`Falha ao enviar as questões: ${response.statusText}`);
        }

        await response.json();
        mostrarMensagem('Questões enviadas com sucesso!', 'success', 5);
        // 4s (não 500ms): dá tempo de ler o aviso antes de sair da página (mín. AA percebido)
        setTimeout(() => { location.href = appPath('/home'); }, 4000);
    } catch (error) {
        console.error('Erro ao enviar as questões:', error);
        mostrarMensagem(`Erro ao enviar as questões: ${error.message}`, 'danger', 5);
    }
}

