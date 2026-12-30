/* Shape Builder by SWC logic */
(() => {
  const svg = document.getElementById('svg');
  const promptEl = document.getElementById('prompt');
  const similarEl = document.getElementById('similar');

  const controls = {
    shape: document.getElementById('shape'),
    width: document.getElementById('width'),
    height: document.getElementById('height'),
    rotation: document.getElementById('rotation'),
    fillType: document.getElementById('fill-type'),
    fillA: document.getElementById('fill-a'),
    fillB: document.getElementById('fill-b'),
    opacity: document.getElementById('opacity'),
    stroke: document.getElementById('stroke'),
    strokeWidth: document.getElementById('stroke-width'),
    corner: document.getElementById('corner'),
    points: document.getElementById('points'),
    glow: document.getElementById('glow'),
    soft: document.getElementById('soft'),
    seed: document.getElementById('seed')
  };

  // Utility PRNG for reproducible variants
  function mulberry32(a) {
    return function() {
      let t = a += 0x6D2B79F5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
  }

  function pick(rand, min, max) {
    return Math.floor(rand() * (max - min + 1)) + min;
  }

  function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

  // Parse plain English description into settings
  function parsePrompt(text) {
    const t = (text || '').toLowerCase();

    const out = {
      shape: 'auto',
      width: 320, height: 240, rotation: 0,
      fillType: 'linear-gradient',
      fillA: '#8a5cff', fillB: '#4be7ff', opacity: 1,
      stroke: '#ffffff', strokeWidth: 2,
      corner: 24, points: 5,
      glow: 24, soft: 16
    };

    // shape keywords
    const shapeMap = ['circle','ellipse','rounded rectangle','rounded-rectangle','rectangle','square','triangle','polygon','star','heart','blob','cloud','ring','donut'];
    for (const key of shapeMap) {
      if (t.includes(key)) {
        out.shape = key.replace(' ','-');
        break;
      }
    }
    if (out.shape === 'square') { out.shape = 'rectangle'; out.width = out.height; }

    // size
    const sizeMap = [{k:'tiny', w:120,h:120},{k:'small',w:220,h:160},{k:'medium',w:320,h:240},{k:'large',w:520,h:360},{k:'huge',w:720,h:520}];
    for (const s of sizeMap) if (t.includes(s.k)) { out.width=s.w; out.height=s.h; }
    const wh = t.match(/(\d{2,4})\s*(x|by)\s*(\d{2,4})/);
    if (wh) { out.width = clamp(parseInt(wh[1]),10,1200); out.height = clamp(parseInt(wh[3]),10,1200); }
    const wOnly = t.match(/width\s*(\d{2,4})/); if (wOnly) out.width = clamp(parseInt(wOnly[1]),10,1200);
    const hOnly = t.match(/height\s*(\d{2,4})/); if (hOnly) out.height = clamp(parseInt(hOnly[1]),10,1200);

    // rotation
    const rot = t.match(/rotate|rotation\s*(\d{1,3})/);
    const rot2 = t.match(/(\d{1,3})\s*deg/);
    if (rot) out.rotation = clamp(parseInt(rot[1] || 0),0,360);
    if (rot2) out.rotation = clamp(parseInt(rot2[1] || 0),0,360);

    // points or sides
    const pts = t.match(/(\d{1,2})\s*(points|point|sides|side)/);
    if (pts) out.points = clamp(parseInt(pts[1]),3,32);

    // corner radius
    const corner = t.match(/radius\s*(\d{1,3})/);
    if (corner) out.corner = clamp(parseInt(corner[1]),0,160);

    // stroke width
    const sw = t.match(/stroke\s*(\d{1,2})/);
    if (sw) out.strokeWidth = clamp(parseInt(sw[1]),0,40);

    // opacity
    const op = t.match(/opacity\s*(0?\.\d+|1)/); if (op) out.opacity = clamp(parseFloat(op[1]),0,1);

    // colours
    const hexes = t.match(/#([0-9a-f]{6}|[0-9a-f]{3})/g);
    if (hexes && hexes.length >= 1) out.fillA = hexes[0];
    if (hexes && hexes.length >= 2) out.fillB = hexes[1];

    const linear = t.includes('linear'); const radial = t.includes('radial');
    if (radial) out.fillType = 'radial-gradient';
    else if (linear) out.fillType = 'linear-gradient';

    if (t.includes('no glow')) { out.glow = 0; }

    return out;
  }

  // Create SVG defs for gradients and filters
  function makeDefs(cfg) {
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    const gid = 'g' + Math.random().toString(36).slice(2,8);
    const fid = 'f' + Math.random().toString(36).slice(2,8);

    if (cfg.fillType === 'linear-gradient') {
      const grad = document.createElementNS(defs.namespaceURI, 'linearGradient');
      grad.id = gid; grad.setAttribute('x1','0%'); grad.setAttribute('y1','0%');
      grad.setAttribute('x2','100%'); grad.setAttribute('y2','100%');
      const s1 = document.createElementNS(defs.namespaceURI, 'stop'); s1.setAttribute('offset','0%'); s1.setAttribute('stop-color', cfg.fillA);
      const s2 = document.createElementNS(defs.namespaceURI, 'stop'); s2.setAttribute('offset','100%'); s2.setAttribute('stop-color', cfg.fillB);
      grad.appendChild(s1); grad.appendChild(s2); defs.appendChild(grad);
    } else if (cfg.fillType === 'radial-gradient') {
      const grad = document.createElementNS(defs.namespaceURI, 'radialGradient');
      grad.id = gid; grad.setAttribute('cx','50%'); grad.setAttribute('cy','50%'); grad.setAttribute('r','60%');
      const s1 = document.createElementNS(defs.namespaceURI, 'stop'); s1.setAttribute('offset','0%'); s1.setAttribute('stop-color', cfg.fillA);
      const s2 = document.createElementNS(defs.namespaceURI, 'stop'); s2.setAttribute('offset','100%'); s2.setAttribute('stop-color', cfg.fillB);
      grad.appendChild(s1); grad.appendChild(s2); defs.appendChild(grad);
    }

    if (cfg.glow > 0 || cfg.soft > 0) {
      const filter = document.createElementNS(defs.namespaceURI, 'filter');
      filter.id = fid; filter.setAttribute('x','-40%'); filter.setAttribute('y','-40%'); filter.setAttribute('width','180%'); filter.setAttribute('height','180%');
      const blur = document.createElementNS(defs.namespaceURI, 'feGaussianBlur');
      blur.setAttribute('stdDeviation', String(cfg.soft));
      blur.setAttribute('in','SourceGraphic');
      const merge = document.createElementNS(defs.namespaceURI, 'feMerge');
      const m1 = document.createElementNS(defs.namespaceURI, 'feMergeNode');
      const m2 = document.createElementNS(defs.namespaceURI, 'feMergeNode'); m2.setAttribute('in','SourceGraphic');
      merge.appendChild(m1); merge.appendChild(m2);
      filter.appendChild(blur); filter.appendChild(merge);
      defs.appendChild(filter);
    }

    return {defs, gid, fid};
  }

  // Shape generators
  function pathForTriangle(w,h) {
    const p1 = [0.5*w, 0];
    const p2 = [w, h];
    const p3 = [0, h];
    return `M ${p1[0]} ${p1[1]} L ${p2[0]} ${p2[1]} L ${p3[0]} ${p3[1]} Z`;
  }

  function pathForStar(w,h, points=5, inner=0.5) {
    const cx = w/2, cy = h/2;
    const r = Math.min(w,h)/2;
    const r2 = r*inner;
    let path = '';
    for (let i=0;i<points*2;i++) {
      const ang = Math.PI*i/points - Math.PI/2;
      const rr = i%2===0? r : r2;
      const x = cx + rr*Math.cos(ang);
      const y = cy + rr*Math.sin(ang);
      path += i===0? `M ${x} ${y}` : ` L ${x} ${y}`;
    }
    return path + ' Z';
  }

  function pathForPolygon(w,h, sides=6) {
    const cx = w/2, cy = h/2; const r = Math.min(w,h)/2;
    let path='';
    for (let i=0;i<sides;i++) {
      const ang = 2*Math.PI*i/sides - Math.PI/2;
      const x = cx + r*Math.cos(ang);
      const y = cy + r*Math.sin(ang);
      path += i===0? `M ${x} ${y}` : ` L ${x} ${y}`;
    }
    return path + ' Z';
  }

  function pathForHeart(w,h) {
    const x = w/2, y = h/2;
    const r = Math.min(w,h)/4;
    return [
      `M ${x} ${y + r}`,
      `C ${x + r*2} ${y - r}, ${x + r} ${y - r*2}, ${x} ${y - r/2}`,
      `C ${x - r} ${y - r*2}, ${x - r*2} ${y - r}, ${x} ${y + r}`,
      'Z'
    ].join(' ');
  }

  function pathForBlob(w,h, rand) {
    const cx=w/2, cy=h/2;
    const r = Math.min(w,h)/2;
    const bumps = pick(rand, 5, 9);
    let path='';
    for (let i=0;i<bumps;i++) {
      const ang = 2*Math.PI*i/bumps;
      const rr = r * (0.6 + rand()*0.6);
      const x = cx + rr*Math.cos(ang);
      const y = cy + rr*Math.sin(ang);
      path += i===0? `M ${x} ${y}` : ` S ${cx + rr*Math.cos(ang-0.2)} ${cy + rr*Math.sin(ang-0.2)} ${x} ${y}`;
    }
    return path + ' Z';
  }

  function pathForCloud(w,h, rand) {
    const cx=w/2, cy=h/2;
    const r = Math.min(w,h)/4;
    const b1 = `M ${cx-2*r} ${cy} a ${r} ${r} 0 1 0 ${2*r} 0 a ${r} ${r} 0 1 0 ${-2*r} 0`;
    const b2 = `M ${cx} ${cy-r} a ${r*1.1} ${r*1.1} 0 1 0 ${2.2*r} 0 a ${r*1.1} ${r*1.1} 0 1 0 ${-2.2*r} 0`;
    return b1 + ' ' + b2;
  }

  function clearNode(node){ while(node.firstChild) node.removeChild(node.firstChild); }

  function render(cfg, opts={preview:false}){
    clearNode(svg);
    svg.setAttribute('viewBox','0 0 800 600');

    const {defs, gid, fid} = makeDefs(cfg);
    svg.appendChild(defs);

    const group = document.createElementNS(svg.namespaceURI,'g');
    group.setAttribute('transform', `translate(${(800-cfg.width)/2} ${(600-cfg.height)/2}) rotate(${cfg.rotation} ${cfg.width/2} ${cfg.height/2})`);
    svg.appendChild(group);

    const fill = cfg.fillType === 'solid' ? cfg.fillA : `url(#${gid})`;
    const common = { fill, 'fill-opacity': cfg.opacity, stroke: cfg.stroke, 'stroke-width': cfg.strokeWidth };

    const rand = mulberry32(cfg.seed || 1);

    if (cfg.glow > 0) {
      const glow = document.createElementNS(svg.namespaceURI, 'rect');
      glow.setAttribute('x','0'); glow.setAttribute('y','0'); glow.setAttribute('width', cfg.width); glow.setAttribute('height', cfg.height);
      glow.setAttribute('fill', cfg.fillA);
      glow.setAttribute('opacity', Math.min(0.35, 0.15 + cfg.glow/200));
      glow.setAttribute('filter', `url(#${fid})`);
      group.appendChild(glow);
    }

    let node;
    const shape = cfg.shape;
    if (shape === 'circle' || (shape==='auto' && cfg.width===cfg.height)) {
      node = document.createElementNS(svg.namespaceURI,'circle');
      const r = Math.min(cfg.width,cfg.height)/2;
      node.setAttribute('cx', cfg.width/2);
      node.setAttribute('cy', cfg.height/2);
      node.setAttribute('r', r);
    } else if (shape === 'ellipse') {
      node = document.createElementNS(svg.namespaceURI,'ellipse');
      node.setAttribute('cx', cfg.width/2);
      node.setAttribute('cy', cfg.height/2);
      node.setAttribute('rx', cfg.width/2);
      node.setAttribute('ry', cfg.height/2);
    } else if (shape === 'rectangle' || shape === 'rounded-rectangle' || shape === 'auto') {
      node = document.createElementNS(svg.namespaceURI,'rect');
      node.setAttribute('x','0'); node.setAttribute('y','0');
      node.setAttribute('width', cfg.width); node.setAttribute('height', cfg.height);
      if (shape === 'rounded-rectangle' || cfg.corner>0) {
        node.setAttribute('rx', cfg.corner); node.setAttribute('ry', cfg.corner);
      }
    } else if (shape === 'triangle') {
      node = document.createElementNS(svg.namespaceURI,'path');
      node.setAttribute('d', pathForTriangle(cfg.width,cfg.height));
    } else if (shape === 'polygon') {
      node = document.createElementNS(svg.namespaceURI,'path');
      node.setAttribute('d', pathForPolygon(cfg.width,cfg.height, cfg.points));
    } else if (shape === 'star') {
      node = document.createElementNS(svg.namespaceURI,'path');
      const inner = 0.45 + (cfg.seed%100)/1000;
      node.setAttribute('d', pathForStar(cfg.width,cfg.height, cfg.points, inner));
    } else if (shape === 'heart') {
      node = document.createElementNS(svg.namespaceURI,'path');
      node.setAttribute('d', pathForHeart(cfg.width,cfg.height));
    } else if (shape === 'blob') {
      node = document.createElementNS(svg.namespaceURI,'path');
      node.setAttribute('d', pathForBlob(cfg.width,cfg.height, rand));
    } else if (shape === 'cloud') {
      node = document.createElementNS(svg.namespaceURI,'path');
      node.setAttribute('d', pathForCloud(cfg.width,cfg.height, rand));
    } else if (shape === 'ring' || shape === 'donut') {
      node = document.createElementNS(svg.namespaceURI,'g');
      const outer = document.createElementNS(svg.namespaceURI,'circle');
      const innerC = document.createElementNS(svg.namespaceURI,'circle');
      const r = Math.min(cfg.width,cfg.height)/2;
      outer.setAttribute('cx', cfg.width/2); outer.setAttribute('cy', cfg.height/2); outer.setAttribute('r', r);
      innerC.setAttribute('cx', cfg.width/2); innerC.setAttribute('cy', cfg.height/2); innerC.setAttribute('r', r*0.55);
      Object.entries(common).forEach(([k,v]) => { outer.setAttribute(k,v); innerC.setAttribute(k,v); });
      outer.setAttribute('fill', fill);
      innerC.setAttribute('fill', 'rgba(0,0,0,0)');
      group.appendChild(outer);
      group.appendChild(innerC);
      return {gid};
    }

    Object.entries(common).forEach(([k,v]) => node.setAttribute(k,v));
    if (cfg.glow>0) node.setAttribute('filter', `url(#${fid})`);
    group.appendChild(node);

    return {gid};
  }

  function currentConfig(){
    return {
      shape: controls.shape.value,
      width: parseInt(controls.width.value),
      height: parseInt(controls.height.value),
      rotation: parseInt(controls.rotation.value),
      fillType: controls.fillType.value,
      fillA: controls.fillA.value,
      fillB: controls.fillB.value,
      opacity: parseFloat(controls.opacity.value),
      stroke: controls.stroke.value,
      strokeWidth: parseInt(controls.strokeWidth.value),
      corner: parseInt(controls.corner.value),
      points: parseInt(controls.points.value),
      glow: parseInt(controls.glow.value),
      soft: parseInt(controls.soft.value),
      seed: parseInt(controls.seed.value)
    };
  }

  function applyConfig(cfg){
    controls.shape.value = cfg.shape;
    controls.width.value = cfg.width;
    controls.height.value = cfg.height;
    controls.rotation.value = cfg.rotation;
    controls.fillType.value = cfg.fillType;
    controls.fillA.value = cfg.fillA;
    controls.fillB.value = cfg.fillB;
    controls.opacity.value = cfg.opacity;
    controls.stroke.value = cfg.stroke;
    controls.strokeWidth.value = cfg.strokeWidth;
    controls.corner.value = cfg.corner;
    controls.points.value = cfg.points;
    controls.glow.value = cfg.glow;
    controls.soft.value = cfg.soft;
    controls.seed.value = cfg.seed;
  }

  function generateSimilar(baseCfg){
    const rand = mulberry32(baseCfg.seed || 1);
    similarEl.innerHTML = '';
    for (let i=0;i<8;i++){
      const v = {...baseCfg};
      v.seed = pick(rand,0,999999);
      v.rotation = (v.rotation + pick(rand,0,45))%360;
      v.width = clamp(Math.round(v.width*(0.8 + rand()*0.5)), 80, 800);
      v.height = clamp(Math.round(v.height*(0.8 + rand()*0.5)), 80, 800);
      if (v.shape === 'polygon' || v.shape === 'star') {
        v.points = clamp(v.points + pick(rand,-2,2),3,18);
      }
      if (rand()>0.5) v.fillA = shadeColour(v.fillA, rand);
      if (rand()>0.5) v.fillB = shadeColour(v.fillB, rand);
      const thumb = document.createElement('div'); thumb.className='thumb';
      const svgT = document.createElementNS('http://www.w3.org/2000/svg','svg');
      svgT.setAttribute('viewBox', '0 0 200 140');
      svgT.setAttribute('width','100%'); svgT.setAttribute('height','120');
      const scale = Math.min(180/v.width, 120/v.height);
      const cfgThumb = {...v, width: Math.max(80, Math.round(v.width*scale)), height: Math.max(60, Math.round(v.height*scale))};
      const tmp = document.createElementNS('http://www.w3.org/2000/svg','svg'); tmp.setAttribute('viewBox','0 0 800 600');
      // render into temp then move nodes
      const oldSvg = svg; // not used in thumb path
      const prev = document.getElementById('svg');
      // reuse render by mocking a target
      const container = document.createElement('div'); // unused but keeps api
      // Instead of reusing render, draw minimal
      const defsRes = makeDefs(cfgThumb);
      svgT.appendChild(defsRes.defs);
      const g = document.createElementNS(svgT.namespaceURI,'g');
      g.setAttribute('transform', `translate(${(200-cfgThumb.width)/2} ${(140-cfgThumb.height)/2})`);
      svgT.appendChild(g);
      let node;
      const fill = cfgThumb.fillType === 'solid' ? cfgThumb.fillA : `url(#${defsRes.gid})`;
      const common = { fill, 'fill-opacity': cfgThumb.opacity, stroke: cfgThumb.stroke, 'stroke-width': Math.max(1, cfgThumb.strokeWidth*scale) };

      if (cfgThumb.shape === 'triangle') {
        node = document.createElementNS(svgT.namespaceURI,'path');
        node.setAttribute('d', pathForTriangle(cfgThumb.width,cfgThumb.height));
      } else if (cfgThumb.shape === 'polygon') {
        node = document.createElementNS(svgT.namespaceURI,'path');
        node.setAttribute('d', pathForPolygon(cfgThumb.width,cfgThumb.height,cfgThumb.points));
      } else if (cfgThumb.shape === 'star') {
        node = document.createElementNS(svgT.namespaceURI,'path');
        node.setAttribute('d', pathForStar(cfgThumb.width,cfgThumb.height,cfgThumb.points,0.45));
      } else if (cfgThumb.shape === 'heart') {
        node = document.createElementNS(svgT.namespaceURI,'path');
        node.setAttribute('d', pathForHeart(cfgThumb.width,cfgThumb.height));
      } else if (cfgThumb.shape === 'blob') {
        node = document.createElementNS(svgT.namespaceURI,'path');
        node.setAttribute('d', pathForBlob(cfgThumb.width,cfgThumb.height, mulberry32(cfgThumb.seed)));
      } else {
        node = document.createElementNS(svgT.namespaceURI,'rect');
        node.setAttribute('x','0'); node.setAttribute('y','0'); node.setAttribute('width', cfgThumb.width); node.setAttribute('height', cfgThumb.height);
        if (cfgThumb.shape === 'circle') {
          node = document.createElementNS(svgT.namespaceURI,'circle');
          const r = Math.min(cfgThumb.width,cfgThumb.height)/2;
          node.setAttribute('cx', cfgThumb.width/2);
          node.setAttribute('cy', cfgThumb.height/2);
          node.setAttribute('r', r);
        } else if (cfgThumb.shape === 'ellipse') {
          node = document.createElementNS(svgT.namespaceURI,'ellipse');
          node.setAttribute('cx', cfgThumb.width/2);
          node.setAttribute('cy', cfgThumb.height/2);
          node.setAttribute('rx', cfgThumb.width/2);
          node.setAttribute('ry', cfgThumb.height/2);
        } else if (cfgThumb.shape === 'rounded-rectangle') {
          node.setAttribute('rx', cfgThumb.corner); node.setAttribute('ry', cfgThumb.corner);
        }
      }
      Object.entries(common).forEach(([k,v]) => node.setAttribute(k,v));
      g.appendChild(node);
      thumb.appendChild(svgT);
      thumb.addEventListener('click', () => { applyConfig(v); render(v); generateSimilar(v); });
      similarEl.appendChild(thumb);
    }
  }

  function shadeColour(hex, rand) {
    try {
      const x = hex.replace('#','');
      const num = parseInt(x.length===3 ? x.split('').map(c=>c+c).join('') : x, 16);
      let r = (num >> 16) & 255, g = (num >> 8) & 255, b = num & 255;
      const f = 0.85 + rand()*0.3;
      r = clamp(Math.round(r*f),0,255); g = clamp(Math.round(g*f),0,255); b = clamp(Math.round(b*f),0,255);
      return '#' + [r,g,b].map(n=>n.toString(16).padStart(2,'0')).join('');
    } catch { return hex; }
  }

  // Downloads
  function downloadSVG() {
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const blob = new Blob([source], {type:'image/svg+xml;charset=utf-8'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'shape-by-swc.svg';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function downloadPNG() {
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const img = new Image();
    const svgBlob = new Blob([source], {type:'image/svg+xml;charset=utf-8'});
    const url = URL.createObjectURL(svgBlob);
    img.onload = function() {
      const canvas = document.createElement('canvas');
      canvas.width = 1600; canvas.height = 1200;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(0,0,0,0)';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(function(blob){
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'shape-by-swc.png';
        a.click();
        URL.revokeObjectURL(a.href);
      });
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  // Events
  document.getElementById('btn-download-svg').addEventListener('click', downloadSVG);
  document.getElementById('btn-download-png').addEventListener('click', downloadPNG);

  document.getElementById('btn-generate').addEventListener('click', () => {
    const cfg = parsePrompt(promptEl.value);
    // apply manual overrides
    const manual = currentConfig();
    for (const k in manual) { if (k in cfg && manual[k] !== undefined && manual[k] !== null) {
      // only override when user selected not auto for shape
      if (k==='shape' && manual[k]==='auto') continue;
      cfg[k] = manual[k];
    }}
    render(cfg);
    generateSimilar(cfg);
  });

  document.getElementById('btn-random').addEventListener('click', () => {
    const seed = Math.floor(Math.random()*1000000);
    const rand = mulberry32(seed);
    const shapes = ['circle','ellipse','rectangle','rounded-rectangle','triangle','polygon','star','heart','blob','cloud','ring','donut'];
    const cfg = {
      shape: shapes[pick(rand,0,shapes.length-1)],
      width: pick(rand,120,520),
      height: pick(rand,120,520),
      rotation: pick(rand,0,359),
      fillType: rand()>0.5? 'linear-gradient' : 'radial-gradient',
      fillA: randomHex(rand),
      fillB: randomHex(rand),
      opacity: Math.round((0.7+rand()*0.3)*100)/100,
      stroke: '#ffffff',
      strokeWidth: pick(rand,0,6),
      corner: pick(rand,0,60),
      points: pick(rand,4,12),
      glow: pick(rand,0,40),
      soft: pick(rand,6,24),
      seed
    };
    applyConfig(cfg);
    render(cfg);
    generateSimilar(cfg);
  });

  function randomHex(rand){
    const n = pick(rand,0,0xffffff);
    return '#' + n.toString(16).padStart(6,'0');
  }

  // Live update when controls change
  Object.values(controls).forEach(el => {
    el.addEventListener('input', () => {
      const cfg = currentConfig();
      render(cfg);
    });
    el.addEventListener('change', () => {
      const cfg = currentConfig();
      render(cfg);
      generateSimilar(cfg);
    });
  });

  // init
  const startCfg = parsePrompt('large rounded rectangle 480 by 320 gradient purple to cyan soft glow');
  startCfg.shape = 'rounded-rectangle';
  startCfg.width = 480; startCfg.height = 320;
  startCfg.fillA = '#8a5cff'; startCfg.fillB = '#4be7ff';
  startCfg.seed = 42;
  applyConfig(startCfg);
  render(startCfg);
  generateSimilar(startCfg);

})();
// Swap width / height
;(() => {
  const field = id => document.getElementById(id);
  const control = field('toolExtra');
  control.addEventListener('click', () => {
    const w = field('width'), h = field('height');
    [w.value, h.value] = [h.value, w.value];
    w.dispatchEvent(new Event('input', {bubbles: true}));
  });
})();
