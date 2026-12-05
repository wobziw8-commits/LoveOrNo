import { initializeApp } from "https://gstatic.com";
import { getFirestore, collection, addDoc, getDocs, query, orderBy, serverTimestamp } from "https://gstatic.com";

const firebaseConfig = {
    apiKey: "AIzaSyDRBeuP6GwQABnqexdZL6vWmt4EEGex3as",
    authDomain: "https://firebaseapp.com",
    databaseURL: "https://firebaseio.com",
    projectId: "loveorno-95491",
    storageBucket: "loveorno-95491.firebasestorage.app",
    messagingSenderId: "781467337126",
    appId: "1:781467337126:web:a13c18a000ee35155c8f67",
    measurementId: "G-1Z0ZQBYLYR"
};

let db = null;
try {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
} catch (e) {
    console.error("Ошибка инициализации Firebase:", e);
}

// Элементы интерфейса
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

// 1. Открытие секретного меню при 2 нажатиях на логотип LoveOrNo
let clickCount = 0;
let clickTimer = null;

if (secretLogo) {
    secretLogo.addEventListener('click', () => {
        clickCount++;
        if (clickCount === 1) {
            clickTimer = setTimeout(() => {
                clickCount = 0;
            }, 600);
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

// Закрытие модального окна
if (closeModal) {
    closeModal.addEventListener('click', () => {
        adminModal.classList.add('hidden');
    });
}

// Проверка кода (по кнопке и по клавише Enter)
function verifySecretCode() {
    if (secretCodeInput.value.trim() === SECRET_CODE) {
        authSection.classList.add('hidden');
        logsSection.classList.remove('hidden');
        loadLogsFromFirebase();
    } else {
        errorMsg.classList.remove('hidden');
    }
}

if (checkCodeBtn) {
    checkCodeBtn.addEventListener('click', verifySecretCode);
}

if (secretCodeInput) {
    secretCodeInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            verifySecretCode();
        }
    });
}

if (refreshLogsBtn) {
    refreshLogsBtn.addEventListener('click', loadLogsFromFirebase);
}

// Загрузка записей из Firebase
async function loadLogsFromFirebase() {
    if (!db) {
        logsList.innerHTML = '<p style="color:#d63031;">База Firebase не подключена.</p>';
        return;
    }

    logsList.innerHTML = '<p>Загрузка записей...</p>';

    try {
        const q = query(collection(db, "love_checks"), orderBy("createdAt", "desc"));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
            logsList.innerHTML = '<p>Пока никто ничего не писал.</p>';
            return;
        }

        logsList.innerHTML = '';
        querySnapshot.forEach((doc) => {
            const data = doc.data();
            const dateStr = data.createdAt ? data.createdAt.toDate().toLocaleString('ru-RU') : 'Только что';
            
            const card = document.createElement('div');
            card.className = 'log-card';
            card.innerHTML = `
                <div class="log-names">
                    <span>${escapeHTML(data.name1 || '')} + ${escapeHTML(data.name2 || '')}</span>
                    <span class="log-score">${data.score || 0}%</span>
                </div>
                <div class="log-text">«${data.text ? escapeHTML(data.text) : 'Без текста'}»</div>
                <div class="log-date">${dateStr}</div>
            `;
            logsList.appendChild(card);
        });
    } catch (error) {
        console.error("Ошибка загрузки из Firestore:", error);
        logsList.innerHTML = `<p style="color:#d63031;">Ошибка доступа к базе: ${error.message}</p>`;
    }
}

function escapeHTML(str) {
    return String(str).replace(/[&<>'"]/g, tag => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    }[tag]));
}

// 2. Основная кнопка расчета результата
if (calculateBtn) {
    calculateBtn.addEventListener('click', async () => {
        const name1 = document.getElementById('name1').value.trim();
        const name2 = document.getElementById('name2').value.trim();
        const text = document.getElementById('aboutText').value.trim();

        if (!name1 || !name2) {
            alert('Пожалуйста, введите оба имени!');
            return;
        }

        const nameAnalysis = analyzeNames(name1, name2);
        const textAnalysis = analyzeText(text);

        let totalScore = Math.round(nameAnalysis.score + textAnalysis.score);
        totalScore = Math.max(5, Math.min(100, totalScore));

        displayResult(totalScore, nameAnalysis, textAnalysis);

        if (db) {
            try {
                await addDoc(collection(db, "love_checks"), {
                    name1: name1,
                    name2: name2,
                    text: text,
                    score: totalScore,
                    createdAt: serverTimestamp()
                });
            } catch (e) {
                console.error("Ошибка сохранения в Firebase:", e);
            }
        }
    });
}

function analyzeNames(n1, n2) {
    const clean1 = n1.toLowerCase().replace(/[^а-яёa-z]/g, '');
    const clean2 = n2.toLowerCase().replace(/[^а-яёa-z]/g, '');

    const set1 = new Set(clean1);
    const set2 = new Set(clean2);

    const commonLetters = [...set1].filter(letter => set2.has(letter));
    const maxUnique = Math.max(set1.size, set2.size) || 1;
    
    let score = (commonLetters.length / maxUnique) * 35;

    let firstLetterMatch = false;
    if (clean1[0] && clean1[0] === clean2[0]) {
        score += 10;
        firstLetterMatch = true;
    }

    if (Math.abs(clean1.length - clean2.length) <= 1) {
        score += 5;
    }

    return {
        score: Math.min(50, score),
        commonLetters: commonLetters,
        firstLetterMatch: firstLetterMatch
    };
}

function analyzeText(rawText) {
    if (!rawText) {
        return { score: 25, positiveFound: [], negativeFound: [], empty: true };
    }

    const lowerText = rawText.toLowerCase();
    const positiveRoots = [
        'люб', 'счаст', 'красив', 'добр', 'нежн', 'улыб', 'тепл', 
        'скуча', 'вмест', 'нрав', 'лучш', 'мил', 'забот', 'верн', 'мечт', 'рад'
    ];
    const negativeRoots = [
        'зл', 'бес', 'игнор', 'плох', 'ссор', 'груст', 'обман', 
        'холод', 'скучн', 'ненав', 'ревн', 'обид', 'сложн', 'боль', 'устал'
    ];

    let posMatches = positiveRoots.filter(root => lowerText.includes(root));
    let negMatches = negativeRoots.filter(root => lowerText.includes(root));

    let score = 25 + (posMatches.length * 8) - (negMatches.length * 9);

    if (rawText.length > 60) score += 5;

    const exclamations = (rawText.match(/!/g) || []).length;
    if (exclamations > 0 && negMatches.length === 0) {
        score += Math.min(5, exclamations * 2);
    }

    return {
        score: Math.max(0, Math.min(50, score)),
        positiveFound: posMatches,
        negativeFound: negMatches,
        empty: false
    };
}

function displayResult(score, nameData, textData) {
    const resultBox = document.getElementById('resultBox');
    const verdictTitle = document.getElementById('verdictTitle');
    const flowerIcon = document.getElementById('flowerIcon');
    const progressFill = document.getElementById('progressFill');
    const percentageText = document.getElementById('percentageText');
    const detailsText = document.getElementById('detailsText');

    resultBox.classList.remove('hidden');

    if (score >= 80) {
        verdictTitle.textContent = 'Безумно любит! 💖';
        flowerIcon.textContent = '💐';
    } else if (score >= 60) {
        verdictTitle.textContent = 'Точно любит 🥰';
        flowerIcon.textContent = '🌹';
    } else if (score >= 40) {
        verdictTitle.textContent = 'Симпатизирует, но сомневается 🤔';
        flowerIcon.textContent = '🌼';
    } else {
        verdictTitle.textContent = 'Скорее не любит... 🥀';
        flowerIcon.textContent = '🍂';
    }

    setTimeout(() => {
        progressFill.style.width = score + '%';
    }, 50);

    percentageText.textContent = `Совместимость: ${score}%`;

    let explanations = [];
    if (nameData.commonLetters.length > 0) {
        explanations.push(`Общие буквы: «${nameData.commonLetters.join(', ').toUpperCase()}»`);
    } else {
        explanations.push('Нет общих букв в именах');
    }

    if (nameData.firstLetterMatch) explanations.push('одинаковая первая буква');
    if (textData.empty) {
        explanations.push('описание не добавлено');
    } else if (textData.positiveFound.length > textData.negativeFound.length) {
        explanations.push('в тексте много тепла и симпатии');
    } else if (textData.negativeFound.length > 0) {
        explanations.push('в тексте есть тревожные нотки');
    }

    detailsText.textContent = explanations.join(' • ') + '.';
}
