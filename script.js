const secretLogo = document.getElementById('secretLogo');
const adminModal = document.getElementById('adminModal');
const closeModal = document.getElementById('closeModal');
const authSection = document.getElementById('authSection');
const logsSection = document.getElementById('logsSection');
const secretCodeInput = document.getElementById('secretCodeInput');
const checkCodeBtn = document.getElementById('checkCodeBtn');
const errorMsg = document.getElementById('errorMsg');
const logsList = document.getElementById('logsList');
const refreshLogsBtn = document.getElementById('refreshLogsBtn');
const calculateBtn = document.getElementById('calculateBtn');

const SECRET_CODE = "BEKAAMAN4025";
let clickCount = 0;
let clickTimer = null;

secretLogo.addEventListener('click', () => {
    clickCount++;
    if (clickCount === 1) {
        clickTimer = setTimeout(() => { clickCount = 0; }, 600);
    } else if (clickCount >= 2) {
        clearTimeout(clickTimer);
        clickCount = 0;
        adminModal.classList.remove('hidden');
        authSection.classList.remove('hidden');
        logsSection.classList.add('hidden');
        secretCodeInput.value = '';
        errorMsg.classList.add('hidden');
        secretCodeInput.focus();
    }
});

closeModal.addEventListener('click', () => adminModal.classList.add('hidden'));

function verifySecretCode() {
    if (secretCodeInput.value.replace(/\s+/g, '').toUpperCase() === SECRET_CODE) {
        authSection.classList.add('hidden');
        logsSection.classList.remove('hidden');
        loadLogsFromDatabase();
    } else {
        errorMsg.classList.remove('hidden');
    }
}

checkCodeBtn.addEventListener('click', verifySecretCode);
secretCodeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') verifySecretCode(); });
refreshLogsBtn.addEventListener('click', loadLogsFromDatabase);

calculateBtn.addEventListener('click', () => {
    const name1 = document.getElementById('name1').value.trim();
    const name2 = document.getElementById('name2').value.trim();
    const text = document.getElementById('aboutText').value.trim();
    if (!name1 || !name2) { alert('Пожалуйста, введите оба имени!'); return; }

    const nameAnalysis = analyzeNames(name1, name2);
    const textAnalysis = analyzeText(text);
    let totalScore = Math.max(3, Math.min(100, Math.round(nameAnalysis.score + textAnalysis.score)));

    displayResult(totalScore, nameAnalysis, textAnalysis);
    saveToDatabase(name1, name2, text, totalScore);
});
function analyzeNames(n1, n2) {
    const clean1 = n1.toLowerCase().replace(/[^а-яёa-z]/g, '');
    const clean2 = n2.toLowerCase().replace(/[^а-яёa-z]/g, '');
    const set1 = new Set(clean1), set2 = new Set(clean2);
    const commonLetters = [...set1].filter(l => set2.has(l));
    let score = (commonLetters.length / (Math.max(set1.size, set2.size) || 1)) * 22;
    let firstLetterMatch = clean1[0] && clean1[0] === clean2[0];
    if (firstLetterMatch) score += 6;
    if (Math.abs(clean1.length - clean2.length) <= 1) score += 2;
    return { score: Math.min(30, score), commonLetters, firstLetterMatch };
}

function analyzeText(rawText) {
    if (!rawText) return { score: 35, positiveFound: [], negativeFound: [], empty: true };
    const lower = rawText.toLowerCase();
    const posWords = ['люб', 'счаст', 'красив', 'добр', 'нежн', 'улыб', 'тепл', 'скуча', 'вмест', 'нрав', 'лучш', 'мил', 'забот', 'верн', 'мечт', 'рад', 'обож', 'влюб', 'целу', 'обним', 'родн', 'душа', 'идеал', 'судьб', 'сердц', 'классн', 'крут', 'хорош', 'симпат', 'думаю', 'нравит', '❤️', '💖', '🥰', '😍', '😘'];
    const negWords = ['зл', 'бес', 'игнор', 'плох', 'ссор', 'груст', 'обман', 'холод', 'скучн', 'ненав', 'ревн', 'обид', 'сложн', 'боль', 'устал', 'расста', 'брос', 'измен', 'преда', 'врет', 'лжет', 'ужас', 'противн', 'раздраж', 'друз', 'френдзон', 'не пиш', 'пропал', 'равнодуш', 'нет чувств', '💔', '😢', '😭', '😡', '😒'];
    const pos = posWords.filter(r => lower.includes(r));
    const neg = negWords.filter(r => lower.includes(r));
    let score = 35 + (pos.length * 12) - (neg.length * 14);
    if (pos.length === 0 && neg.length === 0) score += (rawText.length % 21) - 10;
    if ((rawText.match(/!/g) || []).length > 0 && neg.length === 0) score += 6;
    if ((rawText.match(/\?/g) || []).length > 0) score -= 5;
    return { score: Math.max(0, Math.min(70, score)), positiveFound: pos, negativeFound: neg, empty: false };
}

function displayResult(score, nameData, textData) {
    document.getElementById('resultBox').classList.remove('hidden');
    const title = document.getElementById('verdictTitle'), icon = document.getElementById('flowerIcon');
    if (score >= 80) { title.textContent = 'Безумно любит! 💖'; icon.textContent = '💐'; }
    else if (score >= 60) { title.textContent = 'Точно любит 🥰'; icon.textContent = '🌹'; }
    else if (score >= 40) { title.textContent = 'Симпатизирует, но сомневается 🤔'; icon.textContent = '🌼'; }
    else { title.textContent = 'Скорее не любит... 🥀'; icon.textContent = '🍂'; }
    setTimeout(() => { document.getElementById('progressFill').style.width = score + '%'; }, 50);
    document.getElementById('percentageText').textContent = 'Совместимость: ' + score + '%';
    let exp = [nameData.commonLetters.length > 0 ? 'Общие буквы: «' + nameData.commonLetters.join(', ').toUpperCase() + '»' : 'Нет общих букв в именах'];
    if (nameData.firstLetterMatch) exp.push('одинаковая первая буква');
    if (textData.empty) exp.push('описание не добавлено');
    else if (textData.positiveFound.length > textData.negativeFound.length) exp.push('текст полон тепла и искренних чувств');
    else if (textData.negativeFound.length > 0) exp.push('в описании чувствуется холод или сомнения');
    else exp.push('учтена энергетика вашего описания');
    document.getElementById('detailsText').textContent = exp.join(' • ') + '.';
}

const BIN_ID = "6b1430c09ae09061bb99cd75";
const MASTER_KEY = "$2a$10$XHIe14lK83jV1Qc/ndKIMO6Ki8w0QuHY2ZgomoULqBcyO/65mBJP6";
const BIN_URL = ["https:", "", "api.jsonbin.io", "v3", "b", BIN_ID].join("/");

async function saveToDatabase(name1, name2, text, score) {
    try {
        const res = await fetch(BIN_URL + "/latest", { headers: { "X-Master-Key": MASTER_KEY } });
        const data = await res.json();
        const list = Array.isArray(data.record) ? data.record : [];
        list.unshift({ name1: String(name1), name2: String(name2), text: String(text || ""), score: Number(score), createdAt: new Date().toISOString() });
        await fetch(BIN_URL, {
            method: "PUT",
            headers: { "Content-Type": "application/json", "X-Master-Key": MASTER_KEY },
            body: JSON.stringify(list)
        });
    } catch (e) { console.error("Ошибка сохранения:", e); }
}

function loadLogsFromDatabase() {
    logsList.innerHTML = '<p>Загрузка записей...</p>';
    fetch(BIN_URL + "/latest", { headers: { "X-Master-Key": MASTER_KEY } })
        .then(res => res.json())
        .then(data => {
            if (data.message) { logsList.innerHTML = '<p style="color:red;">Ошибка: ' + data.message + '</p>'; return; }
            const list = Array.isArray(data.record) ? data.record : [];
            if (list.length === 0) { logsList.innerHTML = '<p>Пока записей нет.</p>'; return; }
            logsList.innerHTML = '';
            list.forEach(item => {
                const card = document.createElement('div');
                card.className = 'log-card';
                const dateStr = item.createdAt ? new Date(item.createdAt).toLocaleString('ru-RU') : 'Стартовая запись';
                card.innerHTML = '<div class="log-names"><span>' + (item.name1 || '') + ' + ' + (item.name2 || '') + '</span><span class="log-score">' + (item.score || 0) + '%</span></div><div class="log-text">«' + (item.text ? item.text : 'Без текста') + '»</div><div class="log-date">' + dateStr + '</div>';
                logsList.appendChild(card);
            });
        })
        .catch(err => { logsList.innerHTML = '<p style="color:red;">Ошибка сети: ' + err.message + '</p>'; });
}
