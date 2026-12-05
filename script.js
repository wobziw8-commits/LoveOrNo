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

const SECRET_CODE = "BEKAAMAN4024";
let clickCount = 0;
let clickTimer = null;

if (secretLogo) {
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
}

if (closeModal) closeModal.addEventListener('click', () => adminModal.classList.add('hidden'));

function verifySecretCode() {
    const entered = secretCodeInput.value.replace(/\s+/g, '').toUpperCase();
    if (entered === SECRET_CODE) {
        authSection.classList.add('hidden');
        logsSection.classList.remove('hidden');
        loadLogsFromFirebase();
    } else {
        errorMsg.classList.remove('hidden');
    }
}

if (checkCodeBtn) checkCodeBtn.addEventListener('click', verifySecretCode);
if (secretCodeInput) secretCodeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') verifySecretCode(); });
if (refreshLogsBtn) refreshLogsBtn.addEventListener('click', loadLogsFromFirebase);

if (calculateBtn) {
    calculateBtn.addEventListener('click', () => {
        const name1 = document.getElementById('name1').value.trim();
        const name2 = document.getElementById('name2').value.trim();
        const text = document.getElementById('aboutText').value.trim();
        if (!name1 || !name2) { alert('Пожалуйста, введите оба имени!'); return; }

        const nameAnalysis = analyzeNames(name1, name2);
        const textAnalysis = analyzeText(text);
        let totalScore = Math.max(3, Math.min(100, Math.round(nameAnalysis.score + textAnalysis.score)));

        displayResult(totalScore, nameAnalysis, textAnalysis);
        saveToFirebase(name1, name2, text, totalScore);
    });
}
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
    if (pos.length === 0 && neg.length === 0) {
        score += (rawText.length % 21) - 10; // уникальный эмоциональный отклик даже на нейтральный текст
    }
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

const PROJECT_ID = "loveorno-95491";
const API_KEY = "AIzaSyDRBeuP6GwQABnqexdZL6vWmt4EEGex3as";
const FIRESTORE_URL = "https://googleapis.com" + PROJECT_ID + "/databases/(default)/documents/love_checks?key=" + API_KEY;

function saveToFirebase(name1, name2, text, score) {
    const bodyData = {
        fields: {
            name1: { stringValue: String(name1) },
            name2: { stringValue: String(name2) },
            text: { stringValue: String(text || "") },
            score: { integerValue: String(score) },
            createdAt: { timestampValue: new Date().toISOString() }
        }
    };

    fetch(FIRESTORE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyData)
    }).catch(e => console.error("Ошибка сохранения:", e));
}

function loadLogsFromFirebase() {
    logsList.innerHTML = '<p>Загрузка записей...</p>';

    fetch(FIRESTORE_URL)
        .then(res => res.json())
        .then(data => {
            if (data.error) {
                logsList.innerHTML = '<p style="color:red;">Ошибка Firebase: ' + data.error.message + '</p>';
                return;
            }
            if (!data.documents || data.documents.length === 0) {
                logsList.innerHTML = '<p>Пока записей нет. Сделайте первую проверку на сайте!</p>';
                return;
            }

            // Сортируем от новых к старым
            const docs = data.documents.sort((a, b) => {
                const t1 = a.fields.createdAt ? a.fields.createdAt.timestampValue : "";
                const t2 = b.fields.createdAt ? b.fields.createdAt.timestampValue : "";
                return t2.localeCompare(t1);
            });

            logsList.innerHTML = '';
            docs.forEach(doc => {
                const f = doc.fields || {};
                const n1 = f.name1 ? f.name1.stringValue : '';
                const n2 = f.name2 ? f.name2.stringValue : '';
                const txt = f.text && f.text.stringValue ? f.text.stringValue : 'Без текста';
                const sc = f.score ? f.score.integerValue : 0;
                const rawDate = f.createdAt ? f.createdAt.timestampValue : null;
                const dateStr = rawDate ? new Date(rawDate).toLocaleString('ru-RU') : 'Недавно';

                const card = document.createElement('div');
                card.className = 'log-card';
                card.innerHTML = '<div class="log-names"><span>' + n1 + ' + ' + n2 + '</span><span class="log-score">' + sc + '%</span></div><div class="log-text">«' + txt + '»</div><div class="log-date">' + dateStr + '</div>';
                logsList.appendChild(card);
            });
        })
        .catch(err => {
            logsList.innerHTML = '<p style="color:red;">Ошибка сети: ' + err.message + '</p>';
        });
}
