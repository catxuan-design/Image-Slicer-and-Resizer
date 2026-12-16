#target photoshop

app.bringToFront();

(function () {
    if (!app.documents.length) {
        alert("请先打开文件");
        return;
    }

    var doc = app.activeDocument;
    if (doc.guides.length === 0) {
        alert("当前文档没有参考线，无法自动切图");
        return;
    }

    var confirmed = false;
    var win = new Window("dialog", "根据参考线自动切图");
    win.orientation = "column";
    win.alignChildren = "left";

    var prefixRow = win.add("group");
    prefixRow.add("statictext", undefined, "图层名前缀：");
    var prefixInput = prefixRow.add("edittext", undefined, "切图");
    prefixInput.characters = 16;

    var minRow = win.add("group");
    minRow.add("statictext", undefined, "忽略小于：");
    var minInput = minRow.add("edittext", undefined, "5");
    minInput.characters = 5;
    minRow.add("statictext", undefined, "px 的区域");

    var skipEmptyCheck = win.add("checkbox", undefined, "跳过完全透明的区域");
    skipEmptyCheck.value = true;

    var buttonRow = win.add("group");
    buttonRow.alignment = "center";
    var okButton = buttonRow.add("button", undefined, "开始切图", { name: "ok" });
    buttonRow.add("button", undefined, "取消", { name: "cancel" });
    okButton.onClick = function () { confirmed = true; win.close(1); };

    win.show();
    if (!confirmed) return;

    var prefix = trimText(prefixInput.text) || "切图";
    var minSize = parseInt(minInput.text, 10);
    if (isNaN(minSize) || minSize < 1) minSize = 5;

    var oldDialogs = app.displayDialogs;
    var oldRulerUnits = app.preferences.rulerUnits;
    var sourceSnapshot = null;
    var outputGroup = null;
    var created = 0;
    var skipped = 0;

    try {
        app.displayDialogs = DialogModes.NO;
        app.preferences.rulerUnits = Units.PIXELS;

        var width = doc.width.as("px");
        var height = doc.height.as("px");
        var hGuides = [0, height];
        var vGuides = [0, width];

        for (var i = 0; i < doc.guides.length; i++) {
            var guide = doc.guides[i];
            var pos = guide.coordinate.as("px");
            if (guide.direction === Direction.HORIZONTAL) {
                if (pos > 0 && pos < height) hGuides.push(pos);
            } else {
                if (pos > 0 && pos < width) vGuides.push(pos);
            }
        }

        hGuides = sortAndUnique(hGuides);
        vGuides = sortAndUnique(vGuides);

        // 固定运行开始时的可见合成结果，避免新切片污染后续区域。
        sourceSnapshot = doc.duplicate(doc.name + "_切图快照", false);
        app.activeDocument = doc;

        outputGroup = doc.layerSets.add();
        outputGroup.name = uniqueLayerName(doc, "参考线切图");

        for (var row = 0; row < hGuides.length - 1; row++) {
            for (var col = 0; col < vGuides.length - 1; col++) {
                var left = vGuides[col];
                var right = vGuides[col + 1];
                var top = hGuides[row];
                var bottom = hGuides[row + 1];

                if ((right - left) < minSize || (bottom - top) < minSize) {
                    skipped++;
                    continue;
                }

                var rect = [[left, top], [right, top], [right, bottom], [left, bottom]];
                var copied = false;

                app.activeDocument = sourceSnapshot;
                sourceSnapshot.selection.select(rect);
                try {
                    sourceSnapshot.selection.copy(true);
                    copied = true;
                } catch (copyError) {
                    copied = false;
                }
                sourceSnapshot.selection.deselect();

                if (!copied) {
                    skipped++;
                    continue;
                }

                app.activeDocument = doc;
                doc.selection.select(rect);
                var pasted = doc.paste();
                doc.selection.deselect();

                if (skipEmptyCheck.value && isLayerEmpty(pasted)) {
                    pasted.remove();
                    skipped++;
                    continue;
                }

                pasted.name = prefix + "_行" + pad(row + 1, 2) + "_列" + pad(col + 1, 2);
                pasted.move(outputGroup, ElementPlacement.INSIDE);
                created++;
            }
        }

        app.activeDocument = doc;
        doc.selection.deselect();
        if (created === 0 && outputGroup) {
            outputGroup.remove();
            outputGroup = null;
        } else if (outputGroup) {
            doc.activeLayer = outputGroup;
        }

        alert("切图完成！\n已生成 " + created + " 个图层" + (skipped ? "，跳过 " + skipped + " 个区域" : ""));
    } catch (e) {
        alert("切图失败：\n" + e.message + (e.line ? "\n行号：" + e.line : ""));
    } finally {
        try {
            if (sourceSnapshot) {
                app.activeDocument = sourceSnapshot;
                sourceSnapshot.close(SaveOptions.DONOTSAVECHANGES);
            }
        } catch (closeError) { }
        try { app.activeDocument = doc; } catch (activateError) { }
        app.preferences.rulerUnits = oldRulerUnits;
        app.displayDialogs = oldDialogs;
    }

    function trimText(value) {
        return String(value).replace(/^\s+|\s+$/g, "");
    }

    function sortAndUnique(values) {
        values.sort(function (a, b) { return a - b; });
        var result = [];
        for (var i = 0; i < values.length; i++) {
            if (!result.length || Math.abs(values[i] - result[result.length - 1]) > 0.01) {
                result.push(values[i]);
            }
        }
        return result;
    }

    function pad(value, length) {
        var text = String(value);
        while (text.length < length) text = "0" + text;
        return text;
    }

    function isLayerEmpty(layer) {
        try {
            var bounds = layer.bounds;
            return bounds[2].as("px") <= bounds[0].as("px") || bounds[3].as("px") <= bounds[1].as("px");
        } catch (e) {
            return true;
        }
    }

    function uniqueLayerName(targetDoc, baseName) {
        var used = {};
        for (var i = 0; i < targetDoc.layers.length; i++) used[targetDoc.layers[i].name] = true;
        if (!used[baseName]) return baseName;
        var index = 2;
        while (used[baseName + " " + index]) index++;
        return baseName + " " + index;
    }
})();
