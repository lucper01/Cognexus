/* WebGL point layer, Canvas labels, vector export and touch navigation. */
window.CXScene = function (host, pick) {
  const canvas = document.createElement("canvas"),
    points = document.createElement("canvas"),
    mini = document.createElement("canvas");
  host.replaceChildren(canvas, points, mini);
  mini.className = "cx-mini";
  points.style.pointerEvents = "none";
  const ctx = canvas.getContext("2d"),
    m = mini.getContext("2d"),
    gl = points.getContext("webgl", {
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
  let program, buffer;
  if (gl) {
    program = gl.createProgram();
    function shader(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(program, s);
    }
    shader(
      gl.VERTEX_SHADER,
      "attribute vec3 p;attribute vec3 col;varying vec3 c;void main(){gl_Position=vec4(p.xy,0.,1.);gl_PointSize=p.z;c=col;}",
    );
    shader(
      gl.FRAGMENT_SHADER,
      "precision mediump float;varying vec3 c;uniform float shape;void main(){vec2 v=abs(gl_PointCoord-.5);if((shape<.5&&length(v)>.49)||(shape>1.5&&v.x+v.y>.49))discard;gl_FragColor=vec4(c,1.);}",
    );
    gl.linkProgram(program);
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
      buffer = gl.createBuffer();
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      ["p", "col"].forEach((a, i) => {
        const l = gl.getAttribLocation(program, a);
        gl.enableVertexAttribArray(l);
        gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 24, i * 12);
      });
    }
  }
  let w = 1,
    h = 1,
    dpr = 1,
    z = 1,
    x = 0,
    y = 0,
    bounds,
    selected = -1,
    hover = -1,
    nodes = [],
    edges = [],
    config = {},
    frame = 0,
    neighbors = [],
    labels = [];
  const xy = (n) => [x + z * n.x, y + z * n.y],
    radius = (n) => Math.max(1.7, Math.min(42, n.r * z * config.size));
  function fit() {
    if (!nodes.length) {
      bounds = null;
      draw();
      return;
    }
    const xs = nodes.map((n) => n.x),
      ys = nodes.map((n) => n.y);
    const a = Math.min(...xs) - 45,
      b = Math.min(...ys) - 45,
      W = Math.max(...xs) + 45 - a,
      H = Math.max(...ys) + 45 - b;
    bounds = { a, b, W, H };
    z = Math.min(1.8, (w - 24) / W, (h - 24) / H);
    z = Math.max(0.001, z);
    x = w / 2 - (a + W / 2) * z;
    y = h / 2 - (b + H / 2) * z;
    draw();
  }
  function resize() {
    w = host.clientWidth;
    h = host.clientHeight;
    dpr = Math.min(2, devicePixelRatio);
    for (const c of [canvas, points]) {
      c.width = w * dpr;
      c.height = h * dpr;
    }
    mini.width = 132 * dpr;
    mini.height = 86 * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    m.setTransform(dpr, 0, 0, dpr, 0, 0);
    fit();
  }
  function draw() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(paint);
  }
  function paint() {
    ctx.clearRect(0, 0, w, h);
    m.clearRect(0, 0, 132, 86);
    if (gl) gl.clear(gl.COLOR_BUFFER_BIT);
    labels = [];
    if (!nodes.length || !bounds) return;
    const dark = config.dark,
      ink = dark ? "#f0f3ff" : "#19203c",
      bg = dark ? "#0c1022" : "#f6f7fc";
    const focus = hover >= 0 ? hover : selected,
      group = neighbors[focus],
      coords = nodes.map(xy);
    const data = [];
    labels = [];
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = dark ? "#8291c9" : "#7280a3";
    ctx.globalAlpha = focus < 0 ? 0.36 : 0.12;
    ctx.beginPath();
    for (const e of edges) {
      ctx.moveTo(...coords[e.a]);
      ctx.lineTo(...coords[e.b]);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    for (const e of edges) {
      if (focus >= 0 && e.a !== focus && e.b !== focus) continue;
      if (focus < 0 && !config.arrows) continue;
      const [u, v] = coords[e.a],
        [s, t] = coords[e.b],
        dir = Math.atan2(t - v, s - u);
      ctx.beginPath();
      ctx.moveTo(u, v);
      ctx.lineTo(s, t);
      ctx.strokeStyle = nodes[e.a].color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (config.arrows) {
        ctx.save();
        ctx.translate(s, t);
        ctx.rotate(dir);
        ctx.translate(-radius(nodes[e.b]) - 1, 0);
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-7, -3);
        ctx.lineTo(-7, 3);
        ctx.fill();
        ctx.restore();
      }
    }
    const { a, b, W, H } = bounds,
      mz = Math.min(124 / W, 78 / H);
    ctx.font = "600 12px system-ui";
    ctx.textAlign = "center";
    const candidates = [];
    nodes.forEach((n, i) => {
      const [u, v] = coords[i],
        r = radius(n),
        faded = (group && !group.has(i)) || n.dim;
      const color = faded ? (dark ? "#303955" : "#ced3e0") : n.color;
      m.fillStyle = color;
      m.fillRect(4 + (n.x - a) * mz, 4 + (n.y - b) * mz, 2.4, 2.4);
      if (u < -60 || v < -60 || u > w + 60 || v > h + 60) return;
      if (focus === i || i === selected || n.hit || n.fresh) {
        ctx.beginPath();
        ctx.arc(u, v, r + 4, 0, 7);
        ctx.lineWidth = 2;
        ctx.strokeStyle = n.hit || n.fresh ? "#f5bb60" : ink;
        ctx.stroke();
      }
      if (buffer) {
        const c = parseInt(color.slice(1), 16);
        data.push(
          (2 * u) / w - 1,
          1 - (2 * v) / h,
          2 * r * dpr,
          (c >> 16) / 255,
          ((c >> 8) & 255) / 255,
          (c & 255) / 255,
        );
      } else {
        ctx.fillStyle = color;
        ctx.beginPath();
        if (config.shape === 1) ctx.rect(u - r, v - r, r * 2, r * 2);
        else if (config.shape === 2) {
          ctx.moveTo(u, v - r);
          ctx.lineTo(u + r, v);
          ctx.lineTo(u, v + r);
          ctx.lineTo(u - r, v);
        } else ctx.arc(u, v, r, 0, 7);
        ctx.fill();
      }
      if (
        i === focus ||
        n.hit ||
        (!faded && config.labels && (r > 5 || nodes.length < 30))
      )
        candidates.push({
          i,
          u,
          v,
          r,
          label: n.label,
          rank: i === focus ? 100 : n.hit ? 80 : r,
        });
    });
    const boxes = [];
    for (const { i, u, v, r, label } of candidates.sort(
      (a, b) => b.rank - a.rank,
    )) {
      if (labels.length >= Math.max(4, (w * h) / 18000)) break;
      const t = label.length > 29 ? label.slice(0, 27) + "…" : label,
        half = ctx.measureText(t).width / 2 + 5;
      const left = Math.max(half, Math.min(w - half, u));
      for (const y of [v + r + 15, v - r - 7]) {
        if (
          y < 13 ||
          y > h - 3 ||
          boxes.some(
            ([a, b, c]) =>
              Math.abs(a - left) < half + c && Math.abs(y - b) < 22,
          )
        )
          continue;
        if (
          i !== focus &&
          coords.some(
            ([a, b], j) =>
              j !== i &&
              Math.abs(a - left) < half + radius(nodes[j]) &&
              Math.abs(b - y + 4) < 9 + radius(nodes[j]),
          )
        )
          continue;
        boxes.push([left, y, half]);
        labels.push([t, left, y]);
        break;
      }
    }
    if (buffer) {
      gl.viewport(0, 0, points.width, points.height);
      gl.uniform1f(gl.getUniformLocation(program, "shape"), config.shape);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.POINTS, 0, data.length / 6);
    }
    for (const [t, u, v] of labels) {
      ctx.lineWidth = 4;
      ctx.strokeStyle = bg;
      ctx.strokeText(t, u, v);
      ctx.fillStyle = ink;
      ctx.fillText(t, u, v);
    }
    m.strokeStyle = ink;
    m.strokeRect(
      4 + (-x / z - a) * mz,
      4 + (-y / z - b) * mz,
      (w / z) * mz,
      (h / z) * mz,
    );
  }
  function zoom(f, u = w / 2, v = h / 2) {
    const next = Math.min(12, Math.max(0.001, z * f));
    x = u - ((u - x) * next) / z;
    y = v - ((v - y) * next) / z;
    z = next;
    draw();
  }
  function hit(u, v) {
    let k = -1,
      min = Infinity;
    nodes.forEach((n, i) => {
      const [a, b] = xy(n),
        d = Math.hypot(u - a, v - b);
      if (d < min && d < Math.max(radius(n) + 3, 13)) {
        k = i;
        min = d;
      }
    });
    return k;
  }
  const pointers = new Map();
  let start = null;
  const gap = () => {
    const [a, b] = pointers.values();
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
    start = pointers.size === 1 ? [e.offsetX, e.offsetY] : null;
  };
  canvas.onpointermove = (e) => {
    const u = e.offsetX,
      v = e.offsetY,
      prev = pointers.get(e.pointerId);
    if (!prev) {
      const i = hit(u, v);
      if (hover !== i) {
        hover = i;
        canvas.style.cursor = i < 0 ? "grab" : "pointer";
        draw();
      }
      return;
    }
    const old = pointers.size === 2 ? gap() : 0;
    pointers.set(e.pointerId, [u, v]);
    if (old) {
      zoom(gap() / old, u, v);
      return;
    }
    if (start && Math.hypot(u - start[0], v - start[1]) < 5) return;
    start = null;
    x += u - prev[0];
    y += v - prev[1];
    draw();
  };
  canvas.onpointerleave = () => {
    hover = -1;
    draw();
  };
  canvas.onpointerup = (e) => {
    pointers.delete(e.pointerId);
    if (start) {
      const i = hit(e.offsetX, e.offsetY);
      selected = i;
      hover = -1;
      draw();
      pick(nodes[i] || null);
    }
    start = null;
  };
  canvas.onpointercancel = (e) => {
    pointers.delete(e.pointerId);
    start = null;
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    zoom(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY);
  };
  mini.onclick = (e) => {
    if (!bounds) return;
    const { a, b, W, H } = bounds,
      s = Math.min(124 / W, 78 / H);
    x = w / 2 - z * (a + ((e.offsetX * 132) / mini.clientWidth - 4) / s);
    y = h / 2 - z * (b + ((e.offsetY * 86) / mini.clientHeight - 4) / s);
    draw();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  function svg() {
    const esc = (s) =>
      String(s)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");
    const ink = config.dark ? "white" : "#1a2240";
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      w +
      '" height="' +
      h +
      '" viewBox="0 0 ' +
      w +
      " " +
      h +
      '"><rect width="100%" height="100%" fill="' +
      (config.dark ? "#0c1022" : "#f6f7fc") +
      '"/><defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="' +
      ink +
      '"/></marker></defs>' +
      edges
        .map((e) => {
          const [a, b] = xy(nodes[e.a]),
            [u, v] = xy(nodes[e.b]),
            q = Math.atan2(v - b, u - a),
            r = config.arrows ? radius(nodes[e.b]) : 0;
          return (
            '<line x1="' +
            a +
            '" y1="' +
            b +
            '" x2="' +
            (u - r * Math.cos(q)) +
            '" y2="' +
            (v - r * Math.sin(q)) +
            '" stroke="#7889bc" opacity=".6" ' +
            (config.arrows ? 'marker-end="url(#arrow)"' : "") +
            "/>"
          );
        })
        .join("") +
      nodes
        .map((n) => {
          const [u, v] = xy(n),
            r = radius(n);
          return (
            '<g transform="translate(' +
            u +
            " " +
            v +
            ')" fill="' +
            n.color +
            '"><title>' +
            esc(n.title) +
            "</title>" +
            (config.shape
              ? '<rect x="' +
                -r +
                '" y="' +
                -r +
                '" width="' +
                2 * r +
                '" height="' +
                2 * r +
                '" transform="rotate(' +
                (config.shape === 2 ? 45 : 0) +
                ')"/>'
              : '<circle r="' + r + '"/>') +
            "</g>"
          );
        })
        .join("") +
      labels
        .map(
          ([s, u, v]) =>
            '<text x="' +
            u +
            '" y="' +
            v +
            '" fill="' +
            ink +
            '" text-anchor="middle" font-family="sans-serif" font-size="12">' +
            esc(s) +
            "</text>",
        )
        .join("") +
      "</svg>"
    );
  }
  return {
    fit,
    zoom,
    svg,
    renderer: buffer ? "WebGL" : "Canvas",
    set(n, e, c, focus = -1) {
      nodes = n;
      edges = e;
      config = c;
      selected = focus;
      hover = -1;
      neighbors = n.map((_, i) => new Set([i]));
      e.forEach(({ a, b }) => {
        neighbors[a].add(b);
        neighbors[b].add(a);
      });
      resize();
    },
    select(i) {
      selected = i;
      hover = -1;
      draw();
    },
    search(q) {
      nodes.forEach((n) => {
        n.hit = !!q && n.search.includes(q);
        n.dim = !!q && !n.hit;
      });
      draw();
    },
    destroy() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
};
