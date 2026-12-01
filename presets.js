// Built-in high-contrast procedural artworks so the wallpaper works immediately out of the box.
// Users can upload/drag-and-drop any custom image(s) to replace or rotate with these.

window.WallpaperPresets = (function () {
  function createCanvas(w = 1200, h = 1200) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  // 1. Howling Wolf & Crescent Moon
  function renderMoonWolf() {
    const c = createCanvas(1200, 1200);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 1200, 1200);

    // Soft glowing moon
    const grad = ctx.createRadialGradient(560, 430, 60, 600, 460, 350);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.75, '#e6e6e6');
    grad.addColorStop(0.95, '#999999');
    grad.addColorStop(1, '#000000');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(600, 460, 330, 0, Math.PI * 2);
    ctx.fill();

    // Crescent cutout option: subtle craters instead so wolf silhouette pops inside OR moon behind
    // Let's carve wolf silhouette in dark inside moon + bright rim cliff below!
    ctx.fillStyle = '#181818';
    ctx.beginPath();
    ctx.arc(490, 360, 48, 0, Math.PI * 2);
    ctx.arc(710, 510, 65, 0, Math.PI * 2);
    ctx.arc(640, 310, 32, 0, Math.PI * 2);
    ctx.globalAlpha = 0.18;
    ctx.fill();
    ctx.globalAlpha = 1;

    // Bright stars around
    const stars = [
      [210, 220, 6], [980, 200, 7], [1020, 480, 5], [170, 530, 5],
      [310, 140, 4], [880, 130, 5], [1060, 310, 4], [140, 370, 4],
      [260, 680, 4], [950, 670, 5], [780, 170, 3], [410, 190, 3]
    ];
    stars.forEach(([sx, sy, sr]) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(sx, sy - sr * 2.8);
      ctx.quadraticCurveTo(sx, sy, sx + sr * 2.8, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy + sr * 2.8);
      ctx.quadraticCurveTo(sx, sy, sx - sr * 2.8, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy - sr * 2.8);
      ctx.fill();
    });

    // Dark wolf silhouette cut against the bright moon, plus glowing white cliff edges
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.moveTo(470, 790);
    ctx.lineTo(505, 650); // back leg
    ctx.quadraticCurveTo(515, 560, 555, 505); // back arch
    ctx.quadraticCurveTo(590, 455, 610, 405); // neck back
    ctx.lineTo(598, 375); // ear 1
    ctx.lineTo(618, 386);
    ctx.lineTo(628, 368); // ear 2
    ctx.lineTo(640, 390);
    ctx.quadraticCurveTo(668, 365, 692, 342); // snout up howling
    ctx.quadraticCurveTo(702, 348, 695, 362); // nose tip
    ctx.lineTo(672, 388); // open jaw
    ctx.lineTo(686, 384);
    ctx.quadraticCurveTo(672, 408, 652, 422); // throat
    ctx.quadraticCurveTo(665, 480, 652, 555); // chest
    ctx.lineTo(645, 695); // front leg
    ctx.lineTo(622, 700);
    ctx.lineTo(620, 595);
    ctx.quadraticCurveTo(585, 605, 558, 635); // belly
    ctx.lineTo(535, 740);
    ctx.quadraticCurveTo(485, 705, 448, 675); // bushy tail
    ctx.quadraticCurveTo(450, 735, 470, 790);
    ctx.closePath();
    ctx.fill();

    // Illuminated mountain peak below
    const cliffGrad = ctx.createLinearGradient(600, 690, 600, 1060);
    cliffGrad.addColorStop(0, '#ffffff');
    cliffGrad.addColorStop(0.45, '#9a9a9a');
    cliffGrad.addColorStop(1, '#000000');
    ctx.fillStyle = cliffGrad;
    ctx.beginPath();
    ctx.moveTo(240, 1060);
    ctx.lineTo(485, 745);
    ctx.lineTo(565, 715);
    ctx.lineTo(665, 692);
    ctx.lineTo(745, 785);
    ctx.lineTo(960, 1060);
    ctx.closePath();
    ctx.fill();

    // Shadow side of mountain for dramatic 3D contrast
    ctx.fillStyle = '#141414';
    ctx.beginPath();
    ctx.moveTo(665, 692);
    ctx.lineTo(610, 830);
    ctx.lineTo(675, 930);
    ctx.lineTo(630, 1060);
    ctx.lineTo(960, 1060);
    ctx.lineTo(745, 785);
    ctx.closePath();
    ctx.fill();

    return c.toDataURL('image/png');
  }

  // 2. Deep Space Astronaut Helmet
  function renderAstronaut() {
    const c = createCanvas(1200, 1200);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 1200, 1200);

    // Outer helmet shell shaded sphere
    const helmetGrad = ctx.createRadialGradient(480, 420, 50, 600, 520, 360);
    helmetGrad.addColorStop(0, '#ffffff');
    helmetGrad.addColorStop(0.55, '#cfcfcf');
    helmetGrad.addColorStop(0.85, '#555555');
    helmetGrad.addColorStop(1, '#000000');
    ctx.fillStyle = helmetGrad;
    ctx.beginPath();
    ctx.arc(600, 510, 320, 0, Math.PI * 2);
    ctx.fill();

    // Ear/side pods
    ctx.fillStyle = '#d8d8d8';
    ctx.fillRect(255, 455, 42, 130);
    ctx.fillStyle = '#777777';
    ctx.fillRect(903, 455, 42, 130);

    // Dark reflective visor
    ctx.fillStyle = '#050505';
    ctx.beginPath();
    ctx.ellipse(600, 515, 245, 195, 0, 0, Math.PI * 2);
    ctx.fill();

    // Visor rim ring
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.ellipse(600, 515, 250, 200, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Planet & bright specular reflection inside visor
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(600, 515, 238, 188, 0, 0, Math.PI * 2);
    ctx.clip();

    // Specular highlight arc
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(490, 420, 120, 52, -0.45, 0, Math.PI * 2);
    ctx.fill();

    // Saturn-like ringed planet reflected in visor
    const pGrad = ctx.createRadialGradient(675, 555, 10, 695, 575, 75);
    pGrad.addColorStop(0, '#ffffff');
    pGrad.addColorStop(0.7, '#aaaaaa');
    pGrad.addColorStop(1, '#111111');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(690, 570, 68, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.ellipse(690, 570, 135, 32, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Suit shoulders & neck ring
    const suitGrad = ctx.createLinearGradient(300, 770, 900, 1080);
    suitGrad.addColorStop(0, '#ffffff');
    suitGrad.addColorStop(0.5, '#b0b0b0');
    suitGrad.addColorStop(1, '#252525');
    ctx.fillStyle = suitGrad;
    ctx.beginPath();
    ctx.moveTo(210, 1050);
    ctx.quadraticCurveTo(280, 820, 440, 785);
    ctx.lineTo(760, 785);
    ctx.quadraticCurveTo(920, 820, 990, 1050);
    ctx.closePath();
    ctx.fill();

    // Neck collar detail
    ctx.fillStyle = '#181818';
    ctx.fillRect(435, 775, 330, 34);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(510, 865, 180, 110);
    ctx.fillStyle = '#000000';
    ctx.fillRect(530, 885, 50, 35);
    ctx.beginPath();
    ctx.arc(640, 920, 24, 0, Math.PI * 2);
    ctx.fill();

    return c.toDataURL('image/png');
  }

  // 3. Sacred Geometric Lotus Mandala
  function renderLotusMandala() {
    const c = createCanvas(1200, 1200);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 1200, 1200);

    ctx.translate(600, 600);

    // Concentric rings
    [430, 395, 260, 145].forEach((r, idx) => {
      ctx.strokeStyle = idx % 2 === 0 ? '#ffffff' : '#999999';
      ctx.lineWidth = idx === 0 ? 10 : 6;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Outer 16 lotus petals
    for (let i = 0; i < 16; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 16);
      const grad = ctx.createLinearGradient(0, -180, 0, -390);
      grad.addColorStop(0, '#444444');
      grad.addColorStop(0.6, '#d8d8d8');
      grad.addColorStop(1, '#ffffff');
      ctx.strokeStyle = '#ffffff';
      ctx.fillStyle = grad;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(0, -255);
      ctx.quadraticCurveTo(58, -320, 0, -390);
      ctx.quadraticCurveTo(-58, -320, 0, -255);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Middle 12 petals
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 12 + Math.PI / 12);
      ctx.fillStyle = '#e5e5e5';
      ctx.beginPath();
      ctx.moveTo(0, -145);
      ctx.quadraticCurveTo(46, -205, 0, -258);
      ctx.quadraticCurveTo(-46, -205, 0, -145);
      ctx.fill();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(0, -198, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Inner 8 bright star petals
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 8);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -35);
      ctx.quadraticCurveTo(28, -90, 0, -140);
      ctx.quadraticCurveTo(-28, -90, 0, -35);
      ctx.fill();
      ctx.restore();
    }

    // Center core
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fill();

    // Outer ornamental dots
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI * 2) / 32;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 462, Math.sin(a) * 462, i % 2 === 0 ? 11 : 6, 0, Math.PI * 2);
      ctx.fill();
    }

    return c.toDataURL('image/png');
  }

  // 4. Cyber Ronin Silhouette & Sun
  function renderCyberRonin() {
    const c = createCanvas(1200, 1200);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 1200, 1200);

    // Giant striped cyber sun
    ctx.save();
    ctx.beginPath();
    ctx.arc(600, 500, 350, 0, Math.PI * 2);
    ctx.clip();

    const sunGrad = ctx.createLinearGradient(600, 150, 600, 850);
    sunGrad.addColorStop(0, '#ffffff');
    sunGrad.addColorStop(0.65, '#dcdcdc');
    sunGrad.addColorStop(1, '#666666');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(250, 150, 700, 700);

    // Synthwave horizontal cutouts in lower sun
    ctx.fillStyle = '#000000';
    const cuts = [
      [560, 12], [600, 16], [645, 22], [695, 28], [750, 36], [810, 45]
    ];
    cuts.forEach(([y, h]) => ctx.fillRect(240, y, 720, h));
    ctx.restore();

    // Ronin silhouette in kasa hat + glowing katana slash
    ctx.fillStyle = '#000000';
    // Conical bamboo hat (kasa)
    ctx.beginPath();
    ctx.moveTo(355, 485);
    ctx.quadraticCurveTo(600, 375, 845, 485);
    ctx.quadraticCurveTo(600, 505, 355, 485);
    ctx.fill();

    // Head & flowing cloak
    ctx.beginPath();
    ctx.arc(600, 505, 52, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(475, 565);
    ctx.lineTo(725, 565);
    ctx.lineTo(815, 980);
    ctx.lineTo(395, 980);
    ctx.closePath();
    ctx.fill();

    // Glowing white rim highlights on hat & katana blade
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(360, 483);
    ctx.quadraticCurveTo(600, 378, 840, 483);
    ctx.stroke();

    // Diagonal katana blade gleaming white
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(310, 825);
    ctx.lineTo(925, 320);
    ctx.stroke();

    // Tsuba guard & glowing visor eyes
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(455, 680);
    ctx.lineTo(490, 725);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(558, 505, 30, 8);
    ctx.fillRect(612, 505, 30, 8);

    return c.toDataURL('image/png');
  }

  function getPresets() {
    const list = [];
    if (window.DefaultUserPortrait) {
      list.push({
        id: 'preset-user-portrait',
        name: 'My Portrait',
        dataUrl: window.DefaultUserPortrait,
        builtIn: true
      });
    }
    list.push(
      {
        id: 'preset-wolf',
        name: 'Moon & Wolf',
        dataUrl: renderMoonWolf(),
        builtIn: true
      },
      {
        id: 'preset-astronaut',
        name: 'Deep Space Astronaut',
        dataUrl: renderAstronaut(),
        builtIn: true
      },
      {
        id: 'preset-ronin',
        name: 'Cyber Ronin',
        dataUrl: renderCyberRonin(),
        builtIn: true
      },
      {
        id: 'preset-mandala',
        name: 'Sacred Lotus',
        dataUrl: renderLotusMandala(),
        builtIn: true
      }
    );
    return list;
  }

  return { getPresets };
})();
