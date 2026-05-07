// =====================================
// IMPORTAÇÕES
// =====================================
const qrcode = require("qrcode-terminal");
const { Client, LocalAuth } = require("whatsapp-web.js");

// =====================================
// CONFIGURAÇÃO DO CLIENTE
// =====================================
const client = new Client({
  authStrategy: new LocalAuth(),
  puppeteer: {
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--single-process",
    ],
  },
});

// =====================================
// ESTADO DOS USUÁRIOS
// =====================================
const userState = new Map();
const INACTIVITY_TIMEOUT = 30 * 60 * 1000; // 30 minutos

const stepDefinitions = {
  1: {
    validate: (texto) => ["1", "2"].includes(texto),
    invalidMessage: "Por favor, responda com 1 ou 2.",
    nextStage: 2,
    save: (state, texto) => {
      state.data.purpose = texto === "1" ? "trabalho" : "uso pessoal";
    },
    reply: `Olá 👋 Bem-vindo à *Campos Locações*\n\n` +
      `Trabalhamos com motos no Plano Fidelidade (sem burocracia).\n\n` +
      `Antes de continuar, preciso entender seu perfil.\n\n` +
      `Você pretende usar a moto para:\n\n` +
      `1 - Trabalho (Uber, 99, iFood)\n` +
      `2 - Uso pessoal\n\n` +
      `Digite apenas o número.`,
  },
  2: {
    validate: (texto) => /^\d+(?:[.,]\d+)?$/.test(texto),
    invalidMessage: "Informe apenas um valor numérico, por exemplo 1500 ou 2000.",
    nextStage: 3,
    save: (state, texto) => {
      state.data.monthlyIncome = texto.replace(",", ".");
    },
    reply: `Perfeito 🚀\n\nAgora me informa:\n\nQual sua renda média mensal hoje?\n\n(Ex: 1500, 2000, 3000...)`,
  },
  3: {
    validate: (texto) => ["1", "2"].includes(texto),
    invalidMessage: "Por favor, responda com 1 ou 2.",
    nextStage: 4,
    save: (state, texto) => {
      state.data.experience = texto === "1" ? "sim" : "não";
    },
    reply: `Você já trabalhou com aplicativo ou já alugou moto antes?\n\n` +
      `1 - Sim\n` +
      `2 - Não\n\n` +
      `Digite apenas o número.`,
  },
  4: {
    validate: (texto) => texto.length > 0,
    invalidMessage: "Digite o nome do seu bairro para continuarmos.",
    nextStage: 5,
    save: (state, texto) => {
      state.data.neighborhood = texto;
    },
    reply: `Qual bairro você mora atualmente?`,
  },
  5: {
    validate: (texto) => ["1", "2"].includes(texto),
    invalidMessage: "Por favor, responda com 1 ou 2.",
    nextStage: 6,
    save: (state, texto) => {
      state.data.garage = texto === "1" ? "sim" : "não";
    },
    reply: `Sua casa tem garagem?\n\n` +
      `1 - Sim\n` +
      `2 - Não\n\n` +
      `Digite apenas o número.`,
  },
  6: {
    validate: (texto) => ["1", "2"].includes(texto),
    invalidMessage: "Por favor, responda com 1 ou 2.",
    nextStage: 7,
    save: (state, texto) => {
      state.data.paymentAbility = texto === "1" ? "sim" : "não";
    },
    reply: `Hoje, você consegue pagar uma diária em média de R$ 50 a R$65?\n\n` +
      `1 - Sim\n` +
      `2 - Não\n\n` +
      `Digite apenas o número.`,
  },
  7: {
    validate: (texto) => texto.length > 0,
    invalidMessage: "Conte um pouco mais para continuarmos.",
    nextStage: 8,
    save: (state, texto) => {
      state.data.goals = texto;
    },
    reply: `Agora me conta rapidinho 👇\n\n` +
      `• Por que você quer entrar no Plano Fidelidade?\n` +
      `• Qual seu objetivo com a moto?\n` +
      `• Você pretende ficar com a moto até o final do plano?`,
  },
  8: {
    validate: (texto) => ["1", "2", "3", "4"].includes(texto),
    invalidMessage: "Escolha um modelo válido: 1, 2, 3 ou 4.",
    nextStage: 9,
    save: (state, texto) => {
      const models = {
        1: "Start 160",
        2: "Fan 160",
        3: "Titan 160",
        4: "Fazer 150",
      };
      state.data.model = models[texto];
    },
    reply: `Trabalhamos com os seguintes modelos de motos semi novas:\n\n` +
      `1 - Start 160\n` +
      `2 - Fan 160\n` +
      `3 - Titan 160\n` +
      `4 - Fazer 150\n\n` +
      `Digite apenas o número do modelo.`,
  },
};

const initialMessage = `Olá 👋 Bem-vindo à *Campos Locações*\n\n` +
  `Trabalhamos com motos no Plano Fidelidade (sem burocracia).\n\n` +
  `Antes de continuar, preciso entender seu perfil.\n\n` +
  `Digite apenas o número da opção para começar.`;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const typingDelay = async (chat) => {
  await delay(1200);
  await chat.sendStateTyping();
  await delay(1200);
};

const getResponseText = (msg) => {
  return msg.body ? msg.body.trim().toLowerCase() : "";
};

const sendStepResponse = async (user, chat, stage) => {
  const step = stepDefinitions[stage];
  if (!step) return null;
  return client.sendMessage(user, step.reply);
};

function getUserState(user) {
  if (!userState.has(user)) {
    userState.set(user, {
      stage: 0,
      data: {},
      lastMsg: "",
      lastMsgTime: 0,
      lastInteraction: Date.now(),
    });
  }
  return userState.get(user);
}

function cleanExpiredStates() {
  const now = Date.now();
  for (const [user, state] of userState.entries()) {
    if (now - state.lastInteraction > INACTIVITY_TIMEOUT) {
      userState.delete(user);
    }
  }
}

setInterval(cleanExpiredStates, 60 * 1000);

client.on("qr", (qr) => {
  console.log("📲 Escaneie o QR Code abaixo:");
  qrcode.generate(qr, { small: true });
});

client.on("ready", () => {
  console.log("✅ Tudo certo! WhatsApp conectado.");
});

client.on("auth_failure", (message) => {
  console.error("⚠️ Falha na autenticação:", message);
});

client.on("disconnected", (reason) => {
  console.warn("⚠️ WhatsApp desconectado:", reason);
});

client.initialize();

client.on("message", async (msg) => {
  try {
    if (!msg.from || msg.from.endsWith("@g.us")) return;

    const chat = await msg.getChat();
    if (chat.isGroup) return;

    const texto = getResponseText(msg);
    const user = msg.from;
    const now = Date.now();
    const state = getUserState(user);
    state.lastInteraction = now;

    if (state.lastMsg === texto && now - state.lastMsgTime < 2000) {
      return;
    }
    state.lastMsg = texto;
    state.lastMsgTime = now;

    if (state.stage === 0) {
      if (/^(oi|olá|ola|menu)$/.test(texto)) {
        state.stage = 1;
        await typingDelay(chat);
        return sendStepResponse(user, chat, 1);
      }
      return;
    }

    const step = stepDefinitions[state.stage];
    if (!step) {
      state.stage = 0;
      return;
    }

    if (!step.validate(texto)) {
      await typingDelay(chat);
      return client.sendMessage(user, step.invalidMessage);
    }

    if (step.save) {
      step.save(state, texto);
    }

    state.stage = step.nextStage;

    if (state.stage === 9) {
      await typingDelay(chat);
      return client.sendMessage(
        user,
        `Certo, você solicitou a *${state.data.model}* 🚀\n\n` +
        `Iremos solicitar uma pré-análise de documentos.\n\n` +
        `Seu perfil foi *pré-aprovado* ✅\n\n` +
        `Agora envie:\n\n` +
        `📄 Foto da CNH\n` +
        `🤳 Foto segurando a CNH\n` +
        `🏠 Comprovante de residência\n\n` +
        `Após envio, seguimos para aprovação final.`
      );
    }

    const nextStep = stepDefinitions[state.stage];
    if (nextStep) {
      await typingDelay(chat);
      return sendStepResponse(user, chat, state.stage);
    }

    return;
  } catch (err) {
    console.error("Erro ao processar mensagem:", err);
  }
});
