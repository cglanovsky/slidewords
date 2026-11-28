const sidePadding = 20;

const words = [];
let themesMap = {};
let currentTheme = "";
let themeRevealed = false;

let font;
let chosenWords = [];
let letters = [];
let blocks = [];
let character;
let unit;
let cols, rows;
let numWords = 0;
let gameState = 'PRE_START';
let previousState = 'PRE_START'; 
let moveCount = 0; 
let gameMode = 'random';
let pendingLoadWords = 0;

let validColumns = {};

let activeBlock = null;
let dragStartX, dragStartY;
let blockStartX, blockStartY;
let startCol, startRow; 
let dragAxis = null;
let minBound, maxBound;

let stats = { daily: {} };
let saves = { daily: {}, random: {}, theme: {} };

const csvUrl = "https://docs.google.com/spreadsheets/d/e/2PACX-1vToicUZ8Hmh_kzoz-K6Vpy_ci2B4c8-nr5kK-KOVmAEYhS4IJ2PdVh4EgaQvzIrfOTMddlQG6Vp0drm/pub?gid=0&single=true&output=csv";

function populateWordsArray() {
    fetch(csvUrl)
        .then(response => response.text())
        .then(data => {
            let csvRows = data.trim().split('\n');
            for (let i = 0; i < csvRows.length; i++) {
                let csvCols = csvRows[i].split(',');
                if (csvCols.length > 0) {
                    let w = csvCols[0].replace(/^"|"$/g, '').trim().toUpperCase();
                    if (w.length === 5) {
                        words.push(w);
                        if (csvCols.length > 1) {
                            let t = csvCols[1].replace(/^"|"$/g, '').trim().toUpperCase();
                            if (t && t !== 'NA') {
                                if (!themesMap[t]) themesMap[t] = [];
                                themesMap[t].push(w);
                            }
                        }
                    }
                }
            }
        })
        .catch(error => console.error(error));
}

function setup() {
    if (windowWidth > windowHeight) {
        createCanvas(350, 650);
    } else {
        createCanvas(windowWidth, windowHeight);
    }
    
    angleMode(DEGREES);
    unit = (width - (sidePadding * 2)) / 5;
    cols = 5;
    rows = floor(height / unit);
    textAlign(CENTER, CENTER);
    textFont('Averia Serif Libre');
    
    for (let i = 2; i <= 7; i++) {
        stats.daily[i.toString()] = { last: 0, best: 0, count: 0, sum: 0, lastDateCompleted: "" };
    }
    
    loadStats();
    loadSaves();
    populateWordsArray();
    gameState = 'PRE_START';
}

function windowResized() {
    if (windowWidth > windowHeight) {
        resizeCanvas(350, 650);
    } else {
        resizeCanvas(windowWidth, windowHeight);
    }
    unit = (width - (sidePadding * 2)) / 5;
    rows = floor(height / unit);
    for (let b of blocks) {
        b.w = unit;
        b.h = unit;
        b.x = sidePadding + b.col * unit + unit / 2;
        b.y = b.row * unit + unit / 2;
    }
}

function getTodayStr() {
    let now = new Date();
    return now.getFullYear() + "-" + (now.getMonth() + 1) + "-" + now.getDate();
}

function loadStats() {
    let savedStats = localStorage.getItem('wordGameStats');
    if (savedStats) {
        let parsed = JSON.parse(savedStats);
        if (parsed.daily) {
            stats.daily = parsed.daily;
            for (let i = 2; i <= 7; i++) {
                let k = i.toString();
                if (!stats.daily[k]) {
                    stats.daily[k] = { last: 0, best: 0, count: 0, sum: 0, lastDateCompleted: "" };
                }
                if (stats.daily[k].lastDateCompleted === undefined) {
                    stats.daily[k].lastDateCompleted = "";
                }
            }
        }
    }
}

function saveStats() {
    localStorage.setItem('wordGameStats', JSON.stringify(stats));
}

function updateStats() {
    if (gameMode !== 'daily') return;
    let d = numWords.toString();
    let todayStr = getTodayStr();
    
    if (stats.daily[d].lastDateCompleted === todayStr) {
        return;
    }
    
    stats.daily[d].last = moveCount;
    stats.daily[d].count++;
    stats.daily[d].sum += moveCount;
    
    if (stats.daily[d].best === 0 || moveCount <= stats.daily[d].best) {
        stats.daily[d].best = moveCount;
    }
    
    stats.daily[d].lastDateCompleted = todayStr;
    saveStats();
}

function loadSaves() {
    let savedData = localStorage.getItem('wordGameSavesV2');
    if (savedData) {
        try {
            saves = JSON.parse(savedData);
            if (!saves.daily) saves.daily = {};
            if (!saves.random) saves.random = {};
            if (!saves.theme) saves.theme = {};
        } catch (e) {
            saves = { daily: {}, random: {}, theme: {} };
        }
    }
}

function saveSaves() {
    localStorage.setItem('wordGameSavesV2', JSON.stringify(saves));
}

function seededShuffle(array, s) {
    let currentSeed = s;
    let rng = function() {
        currentSeed = (currentSeed * 9301 + 49297) % 233280;
        return currentSeed / 233280;
    };
    let arrCopy = [...array];
    let m = arrCopy.length, t, i;
    while (m) {
        i = Math.floor(rng() * m--);
        t = arrCopy[m];
        arrCopy[m] = arrCopy[i];
        arrCopy[i] = t;
    }
    return arrCopy;
}

function startGame(selectedNumWords) {
    if (words.length < selectedNumWords) return; 

    numWords = selectedNumWords;
    chosenWords = [];
    letters = [];
    blocks = [];
    moveCount = 0;
    
    let shuffledWords;
    if (gameMode === 'daily') {
        let now = new Date();
        let dateSeed = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
        let hashedSeed = Math.abs(Math.sin(dateSeed) * 10000000);
        shuffledWords = seededShuffle(words, hashedSeed + numWords);
    } else if (gameMode === 'theme') {
        let validThemes = Object.keys(themesMap).filter(t => themesMap[t].length >= numWords);
        if (validThemes.length > 0) {
            currentTheme = random(validThemes);
            shuffledWords = shuffle([...themesMap[currentTheme]]);
        } else {
            shuffledWords = shuffle(words);
        }
        themeRevealed = false;
    } else {
        shuffledWords = shuffle(words);
    }
    
    for (let i = 0; i < numWords; i++) {
        if (gameMode === 'theme') {
            chosenWords.push(shuffledWords[i]);
        } else {
            chosenWords.push(shuffledWords[shuffledWords.length - 1 - i]); 
        }
    }
    
    for (let word = 0; word < numWords; word++) {
        for (let letter = 0; letter < 5; letter++) {
            letters.push(chosenWords[word][letter]);
        }
    }
    
    let spaces = [];
    for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
            spaces.push({col: c, row: r});
        }
    }
    
    if (gameMode === 'daily') {
        let now = new Date();
        let dateSeed = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
        let hashedSeed = Math.abs(Math.sin(dateSeed) * 10000000);
        spaces = seededShuffle(spaces, hashedSeed * 3 + numWords);
    } else {
        spaces = shuffle(spaces);
    }

    for(let i = 0; i < numWords * 5; i++) {
        let space = spaces[i];
        let character = letters[i];
        blocks.push(new Block(space.col, space.row, unit, unit, character));
    }
    
    checkRows();
    gameState = 'PLAY';
    saveGame();
}

function saveGame() {
    if (gameState === 'WIN') return; 
    let todayStr = getTodayStr();
    saves[gameMode][numWords] = {
        date: todayStr,
        numWords: numWords,
        chosenWords: chosenWords,
        validColumns: validColumns,
        moveCount: moveCount, 
        currentTheme: currentTheme,
        themeRevealed: themeRevealed,
        blocksData: blocks.map(b => ({
            col: b.col,
            row: b.row,
            letter: b.letter,
            isGreen: b.isGreen
        }))
    };
    saveSaves();
}

function loadGame(mode, num) {
    let data = saves[mode][num];
    if (!data) return;
    
    numWords = data.numWords;
    chosenWords = data.chosenWords;
    validColumns = data.validColumns;
    moveCount = data.moveCount || 0; 
    currentTheme = data.currentTheme || "";
    themeRevealed = data.themeRevealed || false;
    gameMode = mode;
    
    blocks = [];
    for (let bData of data.blocksData) {
        let newBlock = new Block(bData.col, bData.row, unit, unit, bData.letter);
        newBlock.isGreen = bData.isGreen;
        blocks.push(newBlock);
    }
    
    gameState = 'PLAY';
}

function draw() {
    push();
    let r = map(cos(frameCount / 100), -1, 1, 10, 255);
    let b = map(sin(frameCount / 120), -1, 1, 10, 255);
    let topColor = color(r, 255, 128);
    let bottomColor = color(255, 128, b);
    for (let y = 0; y <= height; y++) {
        let inter = map(y, 0, height, 0, 1);
        let c = lerpColor(topColor, bottomColor, inter);
        stroke(c);
        line(0, y, width, y);
    }
    pop();
    
    if (gameState === 'PRE_START') {
        drawPreStartScreen();
    } else if (gameState === 'PROMPT_LOAD') {
        drawPromptScreen();
    } else if (gameState === 'START') {
        drawStartScreen();
    } else if (gameState === 'DAILY_COMPLETED') {
        drawStartScreen();
        drawDailyCompletedPopup();
    } else if (gameState === 'TUTORIAL') {
        drawTutorialScreen();
    } else if (gameState === 'STATS') {
        drawStatsScreen();
    } else if (gameState === 'PLAY' || gameState === 'WIN') {
        stroke(0);
        for (let i = 0; i < blocks.length; i++) {
            if (blocks[i] !== activeBlock) {
                blocks[i].display();
            }
        }
        
        if (activeBlock) {
            strokeWeight(1);
            activeBlock.display();
        }

        if (gameState === 'WIN') {
            drawWinScreen();
        }
        
        let moveTextH = height * 0.025;
        textSize(moveTextH);
        fill(0);
        noStroke();
        
        textAlign(RIGHT, CENTER);
        text('moves: ' + moveCount, width - 15, height - moveTextH * 0.9);
        
        if (gameMode === 'theme' && currentTheme) {
            textAlign(LEFT, CENTER);
            let dispTxt = themeRevealed ? currentTheme : '*'.repeat(currentTheme.length);
            text(dispTxt, 15, height - moveTextH * 0.9);
        }
        textAlign(CENTER, CENTER);
    }
}

function drawPreStartScreen() {
    noStroke();
    fill(0, 128);
    textSize(55);
    text("SLIDEwords", width / 2 - 2, height / 5 + 2);
    fill(255);
    text("SLIDEwords", width / 2, height / 5);
    
    rectMode(CENTER);
    fill(0, 128);
    rect(width / 2 - 2, height / 2 - 70 + 2, 220, 50, 10);
    fill(200, 128, 64);
    rect(width / 2, height / 2 - 70, 220, 50, 10);
    fill(0);
    textSize(20);
    text("Play Daily Puzzle", width / 2, height / 2 - 70);

    fill(0, 128);
    rect(width / 2 - 2, height / 2 + 2, 220, 50, 10);
    fill(64, 128, 200);
    rect(width / 2, height / 2, 220, 50, 10);
    fill(0);
    text("Play Random Puzzle", width / 2, height / 2);
    
    fill(0, 128);
    rect(width / 2 - 2, height / 2 + 70 + 2, 220, 50, 10);
    fill(128, 200, 64);
    rect(width / 2, height / 2 + 70, 220, 50, 10);
    fill(0);
    text("Play Theme Puzzle", width / 2, height / 2 + 70);

    fill(0, 128);
    rect(width - 75 - 2, height - 35 + 2, 130, 40, 10);
    fill(200);
    rect(width - 75, height - 35, 130, 40, 10);
    fill(0);
    textSize(18);
    text("How to Play", width - 75, height - 35);
}

function drawPromptScreen() {
    fill(255);
    textSize(24);
    text("Saved Game Found", width / 2, height / 4);
    
    fill(200);
    rectMode(CENTER);
    rect(width / 2, height / 2 - 40, 240, 50, 10);
    fill(0);
    textSize(20);
    text("Continue Saved Game", width / 2, height / 2 - 40);
    
    fill(200);
    rectMode(CENTER);
    rect(width / 2, height / 2 + 40, 240, 50, 10);
    fill(0);
    textSize(20);
    text("Start New Game", width / 2, height / 2 + 40);

    fill(200);
    rectMode(CENTER);
    rect(width - 75, height - 35, 130, 40, 10);
    fill(0);
    textSize(18);
    text("How to Play", width - 75, height - 35);
}

function drawStartScreen() {
    fill(255);
    textSize(24);
    text("How many words?", width / 2, height / 6);
    
    let todayStr = getTodayStr();
    
    for (let i = 2; i <= 7; i++) {
        let bx = width / 2;
        let by = height / 4 + (i - 2) * 65; 
        
        let isCompleted = gameMode === 'daily' && stats.daily[i.toString()] && stats.daily[i.toString()].lastDateCompleted === todayStr;
        
        fill(isCompleted ? 120 : 200);
        rectMode(CENTER);
        rect(bx, by, 160, 45, 10);
        
        fill(isCompleted ? 80 : 0);
        textSize(20);
        text(i + " Words", bx, by);
        
        if (isCompleted) {
            stroke(80);
            strokeWeight(2);
            line(bx - 35, by, bx + 35, by);
            noStroke();
        }
    }

    fill(200);
    rectMode(CENTER);
    rect(width - 75, height - 35, 130, 40, 10);
    fill(0);
    textSize(18);
    text("How to Play", width - 75, height - 35);
    
    if (gameMode === 'daily') {
        fill(200);
        rect(75, height - 35, 100, 40, 10);
        fill(0);
        text("Stats", 75, height - 35);
    }
}

function drawDailyCompletedPopup() {
    fill(0, 0, 0, 200);
    rectMode(CORNER);
    rect(0, 0, width, height);

    fill(255);
    textSize(26);
    text("Puzzle Completed!", width / 2, height / 3);
    
    let now = new Date();
    let tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    let diff = tomorrow - now;
    
    let h = floor(diff / (1000 * 60 * 60));
    let m = floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    let s = floor((diff % (1000 * 60)) / 1000);
    
    textSize(20);
    text("Next puzzle in:", width / 2, height / 2 - 20);
    
    textSize(40);
    text(nf(h, 2) + ":" + nf(m, 2) + ":" + nf(s, 2), width / 2, height / 2 + 25);
    
    fill(200);
    rectMode(CENTER);
    rect(width / 2, height / 2 + 100, 100, 40, 10);
    fill(0);
    textSize(18);
    text("Back", width / 2, height / 2 + 100);
}

function drawStatsScreen() {
    fill(0);
    rectMode(CORNER);
    rect(0, 0, width, height);

    fill(255);
    rectMode(CENTER);
    rect(width - 45, 30, 70, 35, 8);
    fill(0);
    textSize(18);
    text("Back", width - 45, 30);

    fill(255);
    textSize(26);
    text("Daily Stats", width / 2, 70);

    textSize(16);
    let startY = 130;
    
    text("Words", width/2 - 120, startY);
    text("Last", width/2 - 60, startY);
    text("Best", width/2, startY);
    text("Avg", width/2 + 60, startY);
    text("Plays", width/2 + 120, startY);
    
    startY += 45;
    
    for(let i = 2; i <= 7; i++) {
        let s = stats.daily[i.toString()] || { last: 0, best: 0, count: 0, sum: 0 };
        let avg = s.count > 0 ? Math.round(s.sum / s.count) : "-";
        let lastVal = s.count > 0 ? s.last : "-";
        let bestVal = s.count > 0 && s.best > 0 ? s.best : "-";
        
        noFill();
        stroke(255);
        strokeWeight(2);
        rectMode(CENTER);
        rect(width/2, startY, 320, 45, 10);
        
        noStroke();
        fill(255);
        text(i, width/2 - 120, startY);
        text(lastVal, width/2 - 60, startY);
        text(bestVal, width/2, startY);
        text(avg, width/2 + 60, startY);
        text(s.count, width/2 + 120, startY);
        
        startY += 65;
    }
}

function drawTutorialScreen() {
    fill(200);
    rectMode(CENTER);
    rect(width - 45, 30, 70, 35, 8);
    fill(0);
    textSize(18);
    text("Back", width - 45, 30);

    fill(255);
    textSize(26);
    text("How to Play", width / 2, 80);

    textSize(18);
    let cycleLength = 600;
    let t = frameCount % cycleLength;
    
    let explanation = "";
    if (t < 150) {
        explanation = "Arrange letters to form 5-letter words.\n\nLetters in any correct column\nwill turn YELLOW.";
    } else if (t < 440) {
        explanation = "Slide letters up, down, left, or right\ninto empty spaces to find their order.";
    } else {
        explanation = "When 5 letters make a word\ntogether in the correct order,\nthey turn GREEN!";
    }
    text(explanation, width / 2, 170);

    let mUnit = 52; 
    let startX = (width - (5 * mUnit)) / 2 + mUnit / 2;
    let startY = 270;

    let mockBlocks = [
        { l: 'W', targetC: 0, path: [{t: 0, c: 0, r: 0}] },
        { l: 'O', path: [{t: 0, c: 2, r: 0}] },
        { l: 'R', path: [{t: 0, c: 4, r: 0}] },
        { l: 'S', path: [{t: 0, c: 0, r: 3}] },
        { l: 'D', path: [{t: 0, c: 2, r: 3}] },
        
        { l: 'S', targetC: 0, path: [
            {t: 0, c: 1, r: 2}, {t: 150, c: 1, r: 2}, {t: 180, c: 0, r: 2}
        ]},
        { l: 'I', targetC: 2, path: [
            {t: 0, c: 1, r: 1}, {t: 180, c: 1, r: 1}, {t: 210, c: 2, r: 1}, {t: 240, c: 2, r: 2}
        ]},
        { l: 'L', targetC: 1, path: [
            {t: 0, c: 3, r: 1}, {t: 240, c: 3, r: 1}, {t: 290, c: 1, r: 1}, {t: 320, c: 1, r: 2}
        ]},
        { l: 'D', targetC: 3, path: [
            {t: 0, c: 4, r: 1}, {t: 320, c: 4, r: 1}, {t: 350, c: 3, r: 1}, {t: 380, c: 3, r: 2}
        ]},
        { l: 'E', targetC: 4, path: [
            {t: 0, c: 3, r: 3}, {t: 380, c: 3, r: 3}, {t: 410, c: 4, r: 3}, {t: 440, c: 4, r: 2}
        ]}
    ];

    for (let b of mockBlocks) {
        let pos = getMockBlockPos(b, t);
        let bx = startX + pos.c * mUnit;
        let by = startY + pos.r * mUnit;
        
        let isGreen = (t >= 440) && (pos.r === 2);
        let isYellow = !isGreen && (b.targetC !== undefined) && (Math.abs(pos.c - b.targetC) < 0.001);

        drawMockBlock(bx, by, mUnit, mUnit, b.l, isGreen, isYellow);
    }
}

function getMockBlockPos(block, t) {
    if (block.path.length === 1) return { c: block.path[0].c, r: block.path[0].r };
    
    for (let i = 0; i < block.path.length - 1; i++) {
        let p1 = block.path[i];
        let p2 = block.path[i+1];
        
        if (t >= p1.t && t <= p2.t) {
            let progress = (t - p1.t) / (p2.t - p1.t);
            let ease = progress < 0.5 ? 2 * progress * progress : -1 + (4 - 2 * progress) * progress;
            return {
                c: lerp(p1.c, p2.c, ease),
                r: lerp(p1.r, p2.r, ease)
            };
        }
    }
    
    if (t < block.path[0].t) return { c: block.path[0].c, r: block.path[0].r };
    return { c: block.path[block.path.length - 1].c, r: block.path[block.path.length - 1].r };
}

function drawMockBlock(x, y, w, h, letter, isGreen, isYellow) {
    push();
    let cLeft, cRight, cTop, cBottom, cCenter;
    
    if (isGreen) {
        cLeft = color(150, 255, 150); cRight = color(0, 120, 0); cTop = color(100, 220, 100); cBottom = color(0, 80, 0); cCenter = color(0, 160, 0);
    } else if (isYellow) {
        cLeft = color(255, 255, 150); cRight = color(150, 150, 0); cTop = color(220, 220, 100); cBottom = color(100, 100, 0); cCenter = color(200, 200, 0);
    } else { 
        cLeft = color(255); cRight = color(96); cTop = color(192); cBottom = color(64); cCenter = color(128);
    }

    fill(cLeft); triangle(x, y, x - w / 2, y - h / 2, x - w / 2, y + h / 2);
    fill(cRight); triangle(x, y, x + w / 2, y - h / 2, x + w / 2, y + h / 2);
    fill(cTop); triangle(x, y, x - w / 2, y - h / 2, x + w / 2, y - h / 2);
    fill(cBottom); triangle(x, y, x - w / 2, y + h / 2, x + w / 2, y + h / 2);
    
    fill(cCenter);
    rectMode(CENTER);
    rect(x, y, w * 0.75, h * 0.75);
    
    fill(0);
    textSize(h * 0.5);
    text(letter, x, y);
    pop();
}

function drawWinScreen() {
    fill(0, 0, 0, 200);
    rectMode(CORNER);
    rect(0, 0, width, height);

    fill(255);
    textSize(36);
    text("You Won!", width / 2, height / 3);
    
    textSize(24);
    text("Total Moves: " + moveCount, width / 2, height / 2 - 20);
    
    if (gameMode === 'daily') {
        let d = numWords.toString();
        if (stats.daily[d] && stats.daily[d].count > 0) {
            let avg = Math.round(stats.daily[d].sum / stats.daily[d].count);
            let diff = moveCount - avg;
            let diffStr = "";
            if (diff > 0) diffStr = diff + " points above average";
            else if (diff < 0) diffStr = Math.abs(diff) + " points below average";
            else diffStr = "Exactly your average score";
            
            textSize(18);
            text(diffStr, width / 2, height / 2 + 15);
        }

        fill(200);
        rectMode(CENTER);
        rect(75, height - 35, 100, 40, 10);
        fill(0);
        textSize(18);
        text("Stats", 75, height - 35);
    }

    fill(200);
    rectMode(CENTER);
    rect(width / 2, height / 2 + 70, 160, 50, 10);
    fill(0);
    textSize(20);
    text("Play Again", width / 2, height / 2 + 70);
}

function mousePressed() {
    if (gameState === 'PRE_START') {
        if (mouseX > width - 140 && mouseX < width - 10 &&
            mouseY > height - 55 && mouseY < height - 15) {
            previousState = gameState; 
            gameState = 'TUTORIAL';
            return false;
        }

        if (mouseX > width/2 - 110 && mouseX < width/2 + 110) {
            if (mouseY > height/2 - 70 - 25 && mouseY < height/2 - 70 + 25) {
                gameMode = 'daily';
                gameState = 'START';
            } else if (mouseY > height/2 - 25 && mouseY < height/2 + 25) {
                gameMode = 'random';
                gameState = 'START';
            } else if (mouseY > height/2 + 70 - 25 && mouseY < height/2 + 70 + 25) {
                gameMode = 'theme';
                gameState = 'START';
            }
        }
    } else if (gameState === 'PROMPT_LOAD') {
        if (mouseX > width - 140 && mouseX < width - 10 &&
            mouseY > height - 55 && mouseY < height - 15) {
            previousState = gameState; 
            gameState = 'TUTORIAL';
            return false;
        }

        if (mouseX > width/2 - 120 && mouseX < width/2 + 120 && 
            mouseY > height/2 - 40 - 25 && mouseY < height/2 - 40 + 25) {
            loadGame(gameMode, pendingLoadWords);
        }
        
        if (mouseX > width/2 - 120 && mouseX < width/2 + 120 && 
            mouseY > height/2 + 40 - 25 && mouseY < height/2 + 40 + 25) {
            startGame(pendingLoadWords);
        }
    } else if (gameState === 'DAILY_COMPLETED') {
        if (mouseX > width/2 - 50 && mouseX < width/2 + 50 && 
            mouseY > height/2 + 80 && mouseY < height/2 + 120) {
            gameState = 'START';
        }
    } else if (gameState === 'START') {
        if (mouseX > width - 140 && mouseX < width - 10 &&
            mouseY > height - 55 && mouseY < height - 15) {
            previousState = gameState; 
            gameState = 'TUTORIAL';
            return false; 
        }
        
        if (gameMode === 'daily') {
            if (mouseX > 25 && mouseX < 125 && mouseY > height - 55 && mouseY < height - 15) {
                previousState = gameState;
                gameState = 'STATS';
                return false;
            }
        }

        let todayStr = getTodayStr();

        for (let i = 2; i <= 7; i++) {
            let bx = width / 2;
            let by = height / 4 + (i - 2) * 65;
            
            if (mouseX > bx - 80 && mouseX < bx + 80 &&
                mouseY > by - 22.5 && mouseY < by + 22.5) {
                
                let isCompleted = gameMode === 'daily' && stats.daily[i.toString()] && stats.daily[i.toString()].lastDateCompleted === todayStr;
                
                if (isCompleted) {
                    gameState = 'DAILY_COMPLETED';
                } else if (gameMode === 'daily') {
                    if (saves.daily[i] && saves.daily[i].date === todayStr) {
                        loadGame('daily', i);
                    } else {
                        startGame(i);
                    }
                } else {
                    if (saves[gameMode] && saves[gameMode][i]) {
                        pendingLoadWords = i;
                        gameState = 'PROMPT_LOAD';
                    } else {
                        startGame(i);
                    }
                }
                break;
            }
        }
    } else if (gameState === 'TUTORIAL' || gameState === 'STATS') {
        if (mouseX > width - 80 && mouseX < width - 10 &&
            mouseY > 12.5 && mouseY < 47.5) {
            gameState = previousState; 
        }
    } else if (gameState === 'PLAY') {
        
        if (gameMode === 'theme' && !themeRevealed && currentTheme) {
            if (mouseY > height - 40 && mouseX < width / 2) {
                themeRevealed = true;
                saveGame();
                return false;
            }
        }

        for (let i = blocks.length - 1; i >= 0; i--) {
            let b = blocks[i];
            if (mouseX > b.x - b.w / 2 && mouseX < b.x + b.w / 2 &&
                mouseY > b.y - b.h / 2 && mouseY < b.y + b.h / 2) {
                
                activeBlock = b;
                dragStartX = mouseX;
                dragStartY = mouseY;
                blockStartX = b.x;
                blockStartY = b.y;
                startCol = b.col; 
                startRow = b.row; 
                dragAxis = null; 
                break;
            }
        }
    } else if (gameState === 'WIN') {
        if (gameMode === 'daily') {
            if (mouseX > 25 && mouseX < 125 && mouseY > height - 55 && mouseY < height - 15) {
                previousState = gameState;
                gameState = 'STATS';
                return false;
            }
        }
        
        if (mouseX > width/2 - 80 && mouseX < width/2 + 80 &&
            mouseY > height/2 + 70 - 25 && mouseY < height/2 + 70 + 25) {
            gameState = 'PRE_START';
        }
    }
    return false;
}

function mouseDragged() {
    if (gameState !== 'PLAY' || !activeBlock) return false;
    
    let dx = mouseX - dragStartX;
    let dy = mouseY - dragStartY;
    
    if (dragAxis === null) {
        if (abs(dx) > 15 || abs(dy) > 15) {
            if (abs(dx) > abs(dy)) {
                dragAxis = 'x';
                calculateBounds('x');
            } else {
                dragAxis = 'y';
                calculateBounds('y');
            }
        }
    }
    
    if (dragAxis === 'x') {
        activeBlock.x = constrain(blockStartX + dx, minBound, maxBound);
        activeBlock.y = blockStartY;
    } else if (dragAxis === 'y') {
        activeBlock.y = constrain(blockStartY + dy, minBound, maxBound);
        activeBlock.x = blockStartX;
    }
    
    return false;
}

function calculateBounds(axis) {
    if (axis === 'x') {
        let leftCol = -1;
        let rightCol = cols;
        
        for (let b of blocks) {
            if (b !== activeBlock && b.row === activeBlock.row) {
                if (b.col < activeBlock.col) leftCol = max(leftCol, b.col);
                if (b.col > activeBlock.col) rightCol = min(rightCol, b.col);
            }
        }
        minBound = sidePadding + (leftCol + 1) * unit + unit / 2;
        maxBound = sidePadding + (rightCol - 1) * unit + unit / 2;
        
    } else if (axis === 'y') {
        let topRow = -1;
        let bottomRow = rows;
        
        for (let b of blocks) {
            if (b !== activeBlock && b.col === activeBlock.col) {
                if (b.row < activeBlock.row) topRow = max(topRow, b.row);
                if (b.row > activeBlock.row) bottomRow = min(bottomRow, b.row);
            }
        }
        minBound = (topRow + 1) * unit + unit / 2;
        maxBound = (bottomRow - 1) * unit + unit / 2;
    }
}

function mouseReleased() {
    if (gameState === 'PLAY' && activeBlock) {
        let newCol = round((activeBlock.x - sidePadding - unit / 2) / unit);
        let newRow = round((activeBlock.y - unit / 2) / unit);
        
        if (newCol !== startCol || newRow !== startRow) {
            moveCount++;
        }

        activeBlock.col = newCol;
        activeBlock.row = newRow;
        
        activeBlock.x = sidePadding + activeBlock.col * unit + unit / 2;
        activeBlock.y = activeBlock.row * unit + unit / 2;
        
        activeBlock = null; 
        
        checkRows();
        saveGame();
    }
    return false;
}

function touchStarted() {
    return mousePressed();
}

function touchMoved() {
    return mouseDragged();
}

function touchEnded() {
    return mouseReleased();
}

function checkRows() {
    for (let b of blocks) {
        b.isGreen = false;
    }

    let unsolvedWords = [...chosenWords];
    
    let rowBlocksMap = {};
    for (let b of blocks) {
        if (!rowBlocksMap[b.row]) rowBlocksMap[b.row] = [];
        rowBlocksMap[b.row].push(b);
    }

    for (let r in rowBlocksMap) {
        let rowBlocks = rowBlocksMap[r];
        
        if (rowBlocks.length === 5) {
            let sortedRow = [...rowBlocks].sort((a, b) => a.col - b.col);
            let spelledWord = sortedRow.map(b => b.letter).join('');
            
            let matchIndex = -1;
            for (let i = 0; i < unsolvedWords.length; i++) {
                if (unsolvedWords[i] === spelledWord) {
                    matchIndex = i;
                    break;
                }
            }
            
            if (matchIndex !== -1) {
                for (let b of rowBlocks) {
                    b.isGreen = true;
                }
                unsolvedWords.splice(matchIndex, 1);
            }
        }
    }
    
    validColumns = {};
    for (let w of unsolvedWords) {
        for (let c = 0; c < 5; c++) {
            let character = w[c];
            if (!validColumns[character]) {
                validColumns[character] = [];
            }
            if (!validColumns[character].includes(c)) {
                validColumns[character].push(c);
            }
        }
    }

    if (unsolvedWords.length === 0 && blocks.length > 0) {
        if (gameState !== 'WIN') {
            updateStats();
            delete saves[gameMode][numWords];
            saveSaves();
            gameState = 'WIN';
        }
    }
}

class Block {
    constructor(col, row, w, h, letter) {
        this.col = col;
        this.row = row;
        this.w = w;
        this.h = h;
        this.letter = letter;
        this.isGreen = false; 
        
        this.x = sidePadding + this.col * this.w + this.w / 2;
        this.y = this.row * this.h + this.h / 2;
    }

    display() {
        push();
        
        let currentCol = round((this.x - sidePadding - this.w / 2) / this.w);
        
        let isYellow = validColumns[this.letter] && validColumns[this.letter].includes(currentCol);
        
        let cLeft, cRight, cTop, cBottom, cCenter;
        
        if (this.isGreen) {
            cLeft = color(150, 255, 150);
            cRight = color(0, 120, 0);
            cTop = color(100, 220, 100);
            cBottom = color(0, 80, 0);
            cCenter = color(0, 160, 0);
        } else if (isYellow) {
            cLeft = color(255, 255, 150);
            cRight = color(150, 150, 0);
            cTop = color(220, 220, 100);
            cBottom = color(100, 100, 0);
            cCenter = color(200, 200, 0);
        } else {
            cLeft = color(255);
            cRight = color(96);
            cTop = color(192);
            cBottom = color(64);
            cCenter = color(128);
        }

        fill(cLeft);
        triangle(this.x, this.y,
                   this.x - this.w / 2, this.y - this.h / 2,
                   this.x - this.w / 2, this.y + this.h / 2);
                   
        fill(cRight);
        triangle(this.x, this.y,
                   this.x + this.w / 2, this.y - this.h / 2,
                   this.x + this.w / 2, this.y + this.h / 2);
                   
        fill(cTop);
        triangle(this.x, this.y,
                   this.x - this.w / 2, this.y - this.h / 2,
                   this.x + this.w / 2, this.y - this.h / 2);
                   
        fill(cBottom);
        triangle(this.x, this.y,
                   this.x - this.w / 2, this.y + this.h / 2,
                   this.x + this.w / 2, this.y + this.h / 2);
                   
        fill(cCenter);
        rectMode(CENTER);
        rect(this.x, this.y, this.w * 0.75, this.h * 0.75);
        
        fill(0);
        textSize(this.h * 0.5);
        text(this.letter, this.x, this.y);
        pop();
    }
}
