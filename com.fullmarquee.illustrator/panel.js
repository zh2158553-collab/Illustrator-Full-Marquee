(function () {
    'use strict';
    const start = document.getElementById('start');
    const action = document.getElementById('action');
    const note = document.getElementById('note');
    const repeat = document.getElementById('repeat');
    const hotkey = document.getElementById('hotkey');
    const bridge = window.__adobe_cep__;
    const cep = window.cep;
    const root = decodeURIComponent(window.location.pathname).replace(/^\/([a-z]:)/i, '$1')
        .replace(/[^/]+$/, '').replace(/\//g, '\\');
    let engine, active = false;
    let listener = null, closing = false, blocked = false;
    try { repeat.checked = localStorage.getItem('fullMarquee.repeat') === 'yes'; } catch (_) {}
    repeat.onchange = function () {
        try { localStorage.setItem('fullMarquee.repeat', repeat.checked ? 'yes' : 'no'); } catch (_) {}
    };
    function status(message, state) {
        note.textContent = message;
        note.setAttribute('data-state', state || '');
    }
    function finish(message, isError) {
        active = false;
        start.disabled = false;
        action.textContent = '开始框选';
        status(message, isError ? 'error' : '');
        if (hotkey) listenForShortcut();
    }
    function fail(message) { finish(message, true); }
    function execute(request, cb) {
        try {
            const script = engine.replace('/*REQUEST*/null', function () { return JSON.stringify(request); });
            bridge.evalScript(script, function (raw) {
                const result = String(raw || '').split('|');
                if (result[0] === 'ERR') return fail(result.slice(1).join(' '));
                if (result[0] !== (request ? 'DONE' : 'OK')) return fail('未收到有效结果，请切回普通画布后重试。');
                cb(result);
            });
        } catch (_) { fail('无法调用 Illustrator，请重新打开面板。'); }
    }
    // Screen-space numbers are valid only between arming this drag and
    // releasing it. The host checks the original view stamp again on commit.
    function parseIndex(value) {
        if (typeof value !== 'string' || value.indexOf('INDEX|') !== 0 || value.slice(-4) !== '|END' || value.length <= 10) return null;
        const layers = [];
        for (const row of value.slice(6,-4).split(';')) {
            const data = row.split(','), path = data[1];
            if (!/^L\d+(?:_\d+)*$/.test(path) || (data.length-3)%6) return null;
            data[1] = '0';
            const v = data.map(Number);
            if (!v.every(Number.isSafeInteger) || v[0]<0 || v[2]<v[0]) return null;
            for(let i=3;i<v.length;i+=6) {
                if(v[i]<0 || v[i]>=v[0] || (i>3 && v[i]<=v[i-6])) return null;
            }
            layers.push({path:path, data:v});
        }
        return layers;
    }
    function possibleHits(layers,req,w,h) {
        if (!layers) return undefined;
        const x=Math.min(req.x0,req.x1), y=Math.min(req.y0,req.y1);
        const r=Math.max(req.x0,req.x1), b=Math.max(req.y0,req.y1);
        if (x<0 || y<0 || r>w || b>h) return undefined;
        const hits = {};
        for (const layer of layers) {
            const v=layer.data, indices=[v[2],v[0]];
            for(let i=3; i<v.length; i+=6) {
                // Include edge contacts for exact host-side rejection.
                // Clipped descendants may narrow an ordinary group's bounds.
                const keep = v[i+5] ? (v[i+3]>=x && v[i+4]>=y && v[i+1]<=r && v[i+2]<=b)
                    : (v[i+1]>=x && v[i+2]>=y && v[i+3]<=r && v[i+4]<=b);
                if (keep) indices.push(v[i]);
            }
            if (indices.length-2 < v[0] && indices.length<2500) hits[layer.path]=indices;
        }
        return hits;
    }
    function collect(w,h,cb) {
        const proc = cep.process;
        const job = proc.createProcess(root + 'Marquee.exe', String(w), String(h), repeat.checked ? 'repeat' : 'once');
        if (job.err !== 0 || !(job.data > 0)) return fail('选框组件未启动，请检查插件目录中的 Marquee.exe。');
        let text = '', done = false, timer;
        function complete(value) {
            if (done) return;
            done = true;
            clearTimeout(timer);
            cb(value);
        }
        const listen = proc.stdout(job.data, function (data) {
            text += typeof data === 'string' ? data : (data && data.data || '');
            const end = text.indexOf('!');
            if (end >= 0) complete(text.slice(0, end).trim());
        });
        if (listen && listen.err) return complete('ERROR');
        proc.onquit(job.data, function () {
            if (!done) timer = setTimeout(function () { complete('ERROR'); }, 220);
        });
        return !done;
    }
    function arm(summary) {
        action.textContent = '请在画布上拖框';
        status(summary || '松开左键完成框选，右键或 Esc 退出。', 'active');
        execute(null, function (info) {
            const w = Number(info[1]), h = Number(info[2]), stamp = info[3];
            if (!Number.isInteger(w) || !Number.isInteger(h) || !stamp) return fail('未能定位画布，请重新打开文档视图。');
            try {
                let layers = null, pending = false, resume = null;
                const started = collect(w, h, function (out) {
                    if (out === 'CANCEL') return finish('已退出框选，保留当前选区。');
                    if (out === 'VIEW' || out === 'SIZE' || out === 'MOVED')
                        return fail('未能匹配画布。请切回普通单窗口视图，停止缩放后再试。');
                    const box = /^BOX\|(-?\d+)\|(-?\d+)\|(-?\d+)\|(-?\d+)\|(set|add|remove)$/.exec(out);
                    if (!box) return fail('未能读取选框，请按 Esc 后重新开始。');
                    const req = {stamp:stamp, x0:+box[1], y0:+box[2], x1:+box[3], y1:+box[4], mode:box[5]};
                    action.textContent = '正在选择…';
                    function commit() {
                        req.candidates = possibleHits(layers,req,w,h);
                        layers = null;
                        execute(req, function (result) {
                            const count = +result[1], skipped = +result[2];
                            const msg = '本次框内有 ' + count + ' 个对象。';
                            if (skipped) return fail(msg + '另有 ' + skipped + ' 个对象无法处理。');
                            if (repeat.checked) setTimeout(function () { arm(msg + '可继续拖框。'); }, 0);
                            else finish(msg);
                        });
                    }
                    if (pending) {
                        resume = commit;
                        // A missing preflight callback must not stall a drag.
                        setTimeout(function () { if (resume) { resume=null; commit(); } }, 180);
                    } else commit();
                });
                if (started && info[4] === 'FAST') {
                    pending = true;
                    const prep = {mode:'prepare',stamp:stamp};
                    try {
                        bridge.evalScript(engine.replace('/*REQUEST*/null',function(){return JSON.stringify(prep);}),function (raw) {
                            pending=false;
                            try { layers=parseIndex(raw); } catch (_) {layers=null;}
                            if (resume) { const commit=resume; resume=null; commit(); }
                        });
                    } catch (_) { pending=false; }
                }
            } catch (_) { fail('无法启动选框组件，请检查扩展文件是否完整。'); }
        });
    }
    start.onclick = function () {
        if (active) return;
        if (!bridge || !cep || !cep.process || !cep.fs) return fail('请从 Illustrator 的扩展功能菜单打开面板。');
        try {
            const source = cep.fs.readFile(root + 'Selection.jsx');
            if (source.err || !source.data || source.data.indexOf('/*REQUEST*/null') < 0)
                return fail('无法加载 Selection.jsx，请重新安装插件。');
            engine = source.data;
            active = true;
            start.disabled = true;
            arm();
        } catch (_) { fail('请在 Illustrator 2024 的扩展面板中运行。'); }
    };
    // Each helper waits for one Alt+V message and exits before starting a drag.
    function disableListener() {
        const current = listener;
        listener = null;
        if (!current) return;
        try {
            const alive = cep.process.isRunning(current.pid);
            if (alive.data === true) cep.process.terminate(current.pid);
        } catch (_) {
            try { cep.process.stdin(current.pid, 'stop\n'); } catch (ignored) {}
        }
    }
    function keyError(text) {
        blocked = true;
        hotkey.checked = false;
        status(text, 'error');
    }
    function listenForShortcut() {
        if (!bridge || !cep || !cep.process || closing || blocked || !hotkey.checked || active || listener) return;
        const proc = cep.process;
        try {
            const job = proc.createProcess(root + 'QuickKey.exe', '--alt-v');
            if (job.err !== 0 || !(job.data > 0)) return keyError('快捷键组件未启动，仍可点击按钮框选。');
            const ticket = listener = {pid:job.data};
            let reply = '';
            function handle(code) {
                if (listener !== ticket || closing) return;
                listener = null;
                if (code === 'FIRE') {
                    if (hotkey.checked && !active) start.onclick();
                } else if (code === 'BUSY') keyError('Alt + V 被占用，释放后可重新开启。');
                else if (code === 'HOST') keyError('请只保留一个 Illustrator 实例，再开启快捷键。');
                else keyError('快捷键已停止，重新打开开关可重试。');
            }
            const reading = proc.stdout(ticket.pid, function (s) {
                reply += typeof s === 'string' ? s : (s && s.data || '');
                const end = reply.indexOf('!');
                if (end >= 0) handle(reply.slice(0,end).trim());
            });
            if (reading && reading.err) throw Error('stdout');
            proc.onquit(ticket.pid, function () {
                if (listener === ticket) setTimeout(function () { handle('EXIT'); }, 350);
            });
        } catch (_) {
            disableListener();
            keyError('快捷键不可用，请重新打开面板。');
        }
    }
    if (hotkey) {
        try { hotkey.checked = localStorage.getItem('fullMarquee.altV') !== 'no'; } catch (_) {}
        hotkey.onchange = function () {
            blocked = false;
            try { localStorage.setItem('fullMarquee.altV', hotkey.checked ? 'yes' : 'no'); } catch (_) {}
            if (hotkey.checked) {
                status('按 Alt + V，松开按键后拖框。');
                listenForShortcut();
            } else {
                disableListener();
                status('快捷键已关闭，可点击上方按钮框选。');
            }
        };
        if (!hotkey.checked) status('点击开始，在画布上按住左键拖动。');
        window.addEventListener('unload', function () { closing = true; disableListener(); });
        listenForShortcut();
    }
})();
