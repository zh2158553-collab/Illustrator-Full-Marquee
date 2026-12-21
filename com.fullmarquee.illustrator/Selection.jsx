// Illustrator ExtendScript, ES3. Values in the request are physical canvas pixels.
// Return a small message to the CEP panel in the same document coordinate system.
(function (request) {
    var oldSystem = app.coordinateSystem;
    try {
        if (!app.documents.length) return "ERR|请先打开一份 Illustrator 文档。";
        app.coordinateSystem = CoordinateSystem.DOCUMENTCOORDINATESYSTEM;
        var doc = app.activeDocument, view = doc.activeView, b = view.bounds;
        var zoom = view.zoom, w = (b[2] - b[0]) * zoom, h = (b[1] - b[3]) * zoom;
        if (Math.abs(view.rotateAngle || 0) > 0.000001)
            return "ERR|请先在 Illustrator 中复位旋转视图，然后重新框选。";
        if (doc.activeLayer.isIsolated)
            return "ERR|请先退出隔离模式，再使用全部框选。";
        if (!(w > 0 && h > 0 && zoom > 0))
            return "ERR|无法读取画布尺寸。请切回普通文档视图。";
        var stamp = encodeURIComponent(doc.name) + ":" + app.documents.length + ":" +
            b.join(",") + ":" + zoom + ":" + doc.views.length;
        if (!request) return "OK|" + Math.round(w) + "|" + Math.round(h) + "|" + stamp + "|FAST";
        if (request.stamp !== stamp) return "ERR|文档或视图已经变化，请重新框选。";
        // Acquire a one-drag numeric snapshot while the user is drawing.
        // Never retain Illustrator object references between script calls.
        if (request.mode === "prepare") {
            var chunks = [], bytes = 0;
            prepare(doc, "L");
            return "INDEX|" + chunks.join(";") + "|END";
        }
        var current = doc.selection;
        if (current && (current.typename === "TextRange" || current.typename === "InsertionPoint" ||
            (current.length === 1 && (current[0].typename === "TextRange" || current[0].typename === "InsertionPoint"))))
            return "ERR|请结束文字编辑后再框选。";
        if (request.mode !== "set" && request.mode !== "add" && request.mode !== "remove")
            return "ERR|框选方式无效。";
        // A tiny tolerance rejects numerical noise when a boundary is coincident.
        var eps = 0.0001;
        var left = b[0] + Math.min(request.x0, request.x1) / zoom + eps;
        var right = b[0] + Math.max(request.x0, request.x1) / zoom - eps;
        var top = b[1] - Math.min(request.y0, request.y1) / zoom - eps;
        var bottom = b[1] - Math.max(request.y0, request.y1) / zoom + eps;
        if (!(left < right && bottom < top)) return "ERR|请拖出有宽度和高度的矩形。";

        function inside(rect) {
            return rect[0] > left && rect[1] < top && rect[2] < right && rect[3] > bottom;
        }
        function outside(rect) {
            return rect[2] <= left || rect[3] >= top || rect[0] >= right || rect[1] <= bottom;
        }
        function isGuide(p) { return p.typename === "PathItem" && p.guides; }
        // Treat clipping groups as units sized to their clipping path. Unmasked
        // content outside that path must not enlarge the target.
        function maskOf(group) {
            var children = group.pageItems, q, j, k;
            for (j = 0, k = children.length; j < k; j++) {
                q = children[j];
                if (q.typename === "PathItem" && q.clipping) return q;
                if (q.typename === "CompoundPathItem" && q.pathItems.length &&
                    q.pathItems[0].clipping) return q;
            }
            return null;
        }
        function prepare(parent, prefix) {
            var list = parent.layers, l, n, layer, path, col, j, m, item, group, r, mask, rows, row;
            for (l = 0, n = list.length; l < n && bytes < 100000; l++) {
                layer = list[l];
                if (layer.isIsolated) throw Error("请先退出隔离模式。");
                if (layer.locked || !layer.visible) continue;
                path = prefix + l;
                col = layer.pageItems;
                m = col.length;
                rows = [path, m];
                for (j = 0; j < m; j++) {
                    item = col[j];
                    group = item.typename === "GroupItem";
                    if (group && item.isIsolated) throw Error("请先退出隔离模式。");
                    mask = group && item.clipped ? maskOf(item) : null;
                    r = (mask || item).visibleBounds;
                    // Outward rounding keeps every possible hit, including
                    // sub-pixel paths. Exact containment is rechecked below.
                    if (r[2] < b[0] || r[0] > b[2] || r[3] > b[1] || r[1] < b[3]) continue;
                    rows.push(j, Math.floor((r[0]-b[0])*zoom), Math.floor((b[1]-r[1])*zoom),
                        Math.ceil((r[2]-b[0])*zoom), Math.ceil((b[1]-r[3])*zoom), group ? 1 : 0);
                    // If a layer is very dense, leave its tail for direct lookup.
                    if (rows.length >= 18002) { j++; break; }
                }
                row = j + "," + rows.join(",");
                bytes += row.length;
                chunks.push(row);
                prepare(layer, path + "_");
            }
        }
        function enclosed(p) {
            var isGroup = p.typename === "GroupItem", mask, rect, items, i, n, child, found = false;
            if (isGroup && p.clipped) {
                mask = maskOf(p);
                if (mask) return inside(mask.visibleBounds);
            }
            rect = p.visibleBounds;
            if (inside(rect)) return true;
            if (!isGroup || outside(rect)) return false;
            // A normal group can contain smaller clipping groups. Check their
            // masks before rejecting the parent on the raw group bounds alone.
            items = p.pageItems;
            var maskedChild = false;
            for (i = 0, n = items.length; i < n; i++) {
                child = items[i];
                if (child.hidden || isGuide(child)) continue;
                if (child.typename === "GroupItem" && (child.clipped || !inside(child.visibleBounds)))
                    maskedChild = true;
                if (!enclosed(child)) return false;
                found = true;
            }
            return found && maskedChild;
        }
        var targets = [], unreadable = 0, isolated = false;
        function visit(parent, prefix) {
            var layers = parent.layers, layer, items, p, i, j, n, m, path, hint, k, stop, pos, type;
            for (i = 0, n = layers.length; i < n; i++) {
                layer = layers[i];
                if (layer.isIsolated) { isolated = true; return; }
                if (layer.locked || !layer.visible) continue;
                items = layer.pageItems;
                path = prefix + i;
                m = items.length;
                hint = request.candidates && request.candidates[path];
                if (!hint || hint[0] !== m || !(hint[1] >= 0 && hint[1] <= m)) hint = null;
                // A hint is [layer length, scanned prefix length, ...possible hits].
                // New layers, count changes and incomplete snapshots fall back
                // to live reads. All shortlisted objects are revalidated.
                k = hint ? 2 : 0;
                stop = hint ? hint.length : 0;
                j = hint ? hint[1] : 0;
                while (k < stop || j < m) {
                    try {
                        pos = k < stop ? hint[k++] : j++;
                        p = items[pos];
                        type = p.typename;
                        if (type === "GroupItem" && p.isIsolated) { isolated = true; return; }
                        if (!enclosed(p)) continue;
                        if (p.hidden || p.locked || (type === "PathItem" && p.guides) || !p.editable) continue;
                        targets.push(p);
                    } catch (ignore) { unreadable++; }
                }
                visit(layer, path + "_");
            }
        }
        visit(doc, "L");
        if (isolated) return "ERR|请先退出隔离模式，再使用全部框选。";
        if (unreadable && targets.length === 0) return "ERR|有对象无法读取，已保留原选区。";
        // Selection is the only document property changed.
        var select = request.mode !== "remove", matched = 0, index = 0;
        if (request.mode === "set") {
            if (!targets.length) {
                if (current && current.length) doc.selection = null;
                return "DONE|0|" + unreadable;
            }
            // Illustrator caps one selection array at 1,000 entries. Apply
            // the rest individually without clearing the first batch.
            var batch = Math.min(1000, targets.length);
            try {
                doc.selection = batch === targets.length ? targets : targets.slice(0, batch);
                matched = index = batch;
            } catch (batchError) {
                doc.selection = null;
            }
        }
        for (; index < targets.length; index++) {
            try { targets[index].selected = select; matched++; } catch (failed) { unreadable++; }
        }
        return "DONE|" + matched + "|" + unreadable;
    } catch (err) {
        return "ERR|Illustrator 无法完成框选。\n" + err.message + "  (" + err.line + ")";
    } finally {
        if (app.coordinateSystem !== oldSystem) app.coordinateSystem = oldSystem;
    }
})(/*REQUEST*/null)
