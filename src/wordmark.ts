/** Preserve the actual bundled Vazirmatn glyphs. Detect isolated letter dots
 * in the rasterized wordmark; animate only those dots, with a clipped accent
 * gradient and no per-frame work while the page is idle. */
type Point = { x: number; y: number };
type Eye = Point & { width: number; height: number; area: number; dx: number; dy: number };

export function setupWordmark(root: HTMLElement): void {
  const canvas = root.querySelector('canvas')!;
  const text = root.querySelector('span')!;
  const out = canvas.getContext('2d');
  const mask = document.createElement('canvas'), m = mask.getContext('2d', { willReadFrequently: true });
  const glow = document.createElement('canvas'), g = glow.getContext('2d');
  if (!out || !m || !g) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let w = 0, h = 0, dpr = 1, font = 76, eyes: Eye[] = [];
  let pixels: Uint8ClampedArray | undefined, target: Point | undefined;
  let frame = 0, blinkStart = -Infinity, blinkDuration = 220;
  let blinkTimer: number | undefined, touchTimer: number | undefined;
  let ink = '', accent = '', pupil = '';

  function scan(): void {
    const W = mask.width, H = mask.height;
    const alpha = m!.getImageData(0, 0, W, H).data;
    pixels = alpha;
    const seen = new Uint8Array(W * H), queue = new Int32Array(W * H);
    const parts: Eye[] = [];
    for (let i = 0; i < W * H; i++) {
      if (seen[i] || alpha[i * 4 + 3]! < 100) continue;
      let head = 0, tail = 1, x0 = W, x1 = 0, y0 = H, y1 = 0;
      seen[i] = 1; queue[0] = i;
      while (head < tail) {
        const p = queue[head++]!, x = p % W, y = Math.floor(p / W);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue;
          const z = yy * W + xx;
          if (!seen[z] && alpha[z * 4 + 3]! >= 100) { seen[z] = 1; queue[tail++] = z; }
        }
      }
      parts.push({x:(x0+x1+1)/(2*dpr), y:(y0+y1+1)/(2*dpr), width:(x1-x0+1)/dpr,
        height:(y1-y0+1)/dpr, area:tail, dx:0, dy:0});
    }
    const largest = Math.max(1, ...parts.map(p => p.area));
    eyes = parts.filter(p => p.area < largest*.24 && p.width >= font*.04 && p.height >= font*.04 &&
      p.width < font*.30 && p.height < font*.27 && p.width/p.height > .63 && p.width/p.height < 1.6)
      .sort((a,b) => a.area-b.area).slice(0,3);
  }

  function setup(): void {
    if (!root.isConnected) return;
    const r = root.getBoundingClientRect(), style = getComputedStyle(root);
    w = r.width; h = r.height;
    if (!w || !h) return;
    dpr = Math.min(2, devicePixelRatio || 1); font = parseFloat(style.fontSize);
    const palette = getComputedStyle(document.documentElement);
    ink = style.color; accent = palette.getPropertyValue('--accent').trim(); pupil = palette.backgroundColor;
    for (const c of [canvas, mask, glow]) { c.width = Math.round(w*dpr); c.height = Math.round(h*dpr); }
    m!.setTransform(dpr,0,0,dpr,0,0);
    m!.font = style.fontWeight + ' ' + font + 'px "Vazirmatn Variable", Tahoma, sans-serif';
    m!.direction = 'rtl'; m!.textAlign = 'center'; m!.textBaseline = 'alphabetic';
    // Match the wordmark's actual font weight and letter spacing.
    if ('letterSpacing' in m!) m!.letterSpacing = style.letterSpacing;
    const bounds = m!.measureText(text.textContent ?? 'جفنگ');
    m!.fillStyle = ink;
    m!.fillText(text.textContent ?? 'جفنگ',w/2,h/2+(bounds.actualBoundingBoxAscent-bounds.actualBoundingBoxDescent)/2);
    scan();
    // Never replace the font with a broken or misdetected wordmark.
    root.dataset.eyeCount = String(eyes.length);
    if (eyes.length !== 3) { canvas.hidden = true; root.classList.remove('enhanced'); return; }
    root.classList.add('enhanced'); canvas.hidden = false; schedule();
  }

  function insideGlyph(x: number, y: number): boolean {
    const xx = Math.floor(x*dpr), yy = Math.floor(y*dpr);
    return !!pixels && xx>=0 && yy>=0 && xx<mask.width && yy<mask.height && pixels[(yy*mask.width+xx)*4+3]!>35;
  }
  function draw(): void {
    frame = 0;
    if (canvas.hidden || document.hidden) return;
    const age = performance.now()-blinkStart, blinking = age>=0 && age<blinkDuration;
    const openness = blinking ? 1-.87*Math.sin(Math.PI*age/blinkDuration)**2 : 1;
    out!.setTransform(1,0,0,1,0,0); out!.clearRect(0,0,canvas.width,canvas.height); out!.drawImage(mask,0,0);
    const r = root.getBoundingClientRect();
    const local = target && {x:target.x-r.left,y:target.y-r.top};
    if (local && insideGlyph(local.x,local.y)) {
      g!.setTransform(1,0,0,1,0,0); g!.clearRect(0,0,glow.width,glow.height); g!.globalCompositeOperation='source-over'; g!.drawImage(mask,0,0);
      g!.globalCompositeOperation='source-in';
      const cx=local.x*dpr,cy=local.y*dpr,radius=Math.max(12,font*.19)*dpr;
      const gradient=g!.createRadialGradient(cx,cy,0,cx,cy,radius);
      gradient.addColorStop(0,accent); gradient.addColorStop(.24,accent+'eb'); gradient.addColorStop(.58,accent+'80'); gradient.addColorStop(1,accent+'00');
      g!.fillStyle=gradient; g!.fillRect(0,0,glow.width,glow.height); g!.globalCompositeOperation='source-over'; out!.drawImage(glow,0,0);
    }
    out!.setTransform(dpr,0,0,dpr,0,0);
    let moving=false;
    for (const eye of eyes) {
      const size=Math.min(eye.width,eye.height), radius=size*.155,max=size*.16;
      let tx=0,ty=0;
      if (local && !motion.matches) {
        const vx=local.x-eye.x,vy=local.y-eye.y,dist=Math.hypot(vx,vy)||1,amount=Math.min(max,dist*.15);
        tx=vx/dist*amount;ty=vy/dist*amount;
      }
      const ease=motion.matches?1:.28;eye.dx+=(tx-eye.dx)*ease;eye.dy+=(ty-eye.dy)*ease;
      if(Math.abs(tx-eye.dx)+Math.abs(ty-eye.dy)>.025)moving=true;
      if(blinking){
        const pad=1,ex=eye.x-eye.width/2-pad,ey=eye.y-eye.height/2-pad,ew=eye.width+pad*2,eh=eye.height+pad*2;
        out!.clearRect(ex,ey,ew,eh);
        out!.drawImage(mask,ex*dpr,ey*dpr,ew*dpr,eh*dpr,ex,eye.y-eh*openness/2,ew,eh*openness);
      }
      out!.fillStyle=pupil;out!.beginPath();out!.ellipse(eye.x+eye.dx,eye.y+eye.dy*openness,radius,radius*openness,0,0,2*Math.PI);out!.fill();
    }
    if(moving||blinking)schedule();
  }
  function schedule(): void { if(!frame && !document.hidden)frame=requestAnimationFrame(draw); }
  function nextBlink(): void {
    clearTimeout(blinkTimer);
    if (motion.matches || document.hidden) return;
    blinkTimer=window.setTimeout(()=>{
      blinkStart=performance.now();blinkDuration=160+Math.random()*100;schedule();nextBlink();
    }, 3000+Math.random()*6500);
  }
  function point(e: PointerEvent): void {
    clearTimeout(touchTimer); target={x:e.clientX,y:e.clientY};schedule();
  }
  function leave(): void { target=undefined;schedule(); }
  window.addEventListener('pointermove',point,{passive:true});
  window.addEventListener('pointerdown',point,{passive:true});
  window.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')touchTimer=window.setTimeout(leave,650);},{passive:true});
  window.addEventListener('pointercancel',leave);
  document.documentElement.addEventListener('pointerleave',leave);
  window.addEventListener('blur',leave);
  motion.addEventListener('change',()=>{blinkStart=-Infinity;nextBlink();schedule();});
  document.addEventListener('visibilitychange',()=>{blinkStart=-Infinity;nextBlink();if(!document.hidden)schedule();});
  new ResizeObserver(setup).observe(root);
  new MutationObserver(setup).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  void document.fonts.load('850 76px "Vazirmatn Variable"','جفنگ').then(setup).catch(()=>{});
  void document.fonts.ready.then(setup);
  setup();nextBlink();
}
