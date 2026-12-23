// Motor de diferencias HTML (htmldiff, MIT), traído del «BOE Comparador» de Tab-unico-y-herramientas (tools/boe/htmldiff.js). Con nivel «frase» y comparación por bloques (diff.blocks).
(() => {
      var Match,
      calculate_operations,
      consecutive_where,
      create_index,
      diff,
      find_match,
      find_matching_blocks,
      html_to_tokens,
      is_end_of_tag,
      is_start_of_tag,
      is_tag,
      is_whitespace,
      isnt_tag,
      op_map,
      recursively_find_matching_blocks,
      render_operations,
      wrap;
    is_end_of_tag = function (char) {
      return char === ">";
    };
    is_start_of_tag = function (char) {
      return char === "<";
    };
    is_whitespace = function (char) {
      return /^\s+$/.test(char);
    };
    is_tag = function (token) {
      return /^\s*<[^>]+>\s*$/.test(token);
    };
    isnt_tag = function (token) {
      return !is_tag(token);
    };
    Match = class Match {
      constructor(start_in_before1, start_in_after1, length1) {
        this.start_in_before = start_in_before1;
        this.start_in_after = start_in_after1;
        this.length = length1;
        this.end_in_before = this.start_in_before + this.length - 1;
        this.end_in_after = this.start_in_after + this.length - 1;
      }
    };
    html_to_tokens = function (html) {
      var char, current_word, i, len, mode, words;
      mode = "char";
      current_word = "";
      words = [];
      for (i = 0, len = html.length; i < len; i++) {
        char = html[i];
        switch (mode) {
          case "tag":
            if (is_end_of_tag(char)) {
              current_word += ">";
              words.push(current_word);
              current_word = "";
              if (is_whitespace(char)) {
                mode = "whitespace";
              } else {
                mode = "char";
              }
            } else {
              current_word += char;
            }
            break;
          case "char":
            if (is_start_of_tag(char)) {
              if (current_word) {
                words.push(current_word);
              }
              current_word = "<";
              mode = "tag";
            } else if (/\s/.test(char)) {
              if (current_word) {
                words.push(current_word);
              }
              current_word = char;
              mode = "whitespace";
            } else if (/[\w\#@]+/i.test(char)) {
              current_word += char;
            } else {
              if (current_word) {
                words.push(current_word);
              }
              current_word = char;
            }
            break;
          case "whitespace":
            if (is_start_of_tag(char)) {
              if (current_word) {
                words.push(current_word);
              }
              current_word = "<";
              mode = "tag";
            } else if (is_whitespace(char)) {
              current_word += char;
            } else {
              if (current_word) {
                words.push(current_word);
              }
              current_word = char;
              mode = "char";
            }
            break;
          default:
            throw new Error(`Unknown mode ${mode}`);
        }
      }
      if (current_word) {
        words.push(current_word);
      }
      return words;
    };
    find_match = function (
      before_tokens,
      after_tokens,
      index_of_before_locations_in_after_tokens,
      start_in_before,
      end_in_before,
      start_in_after,
      end_in_after
    ) {
      var best_match_in_after,
        best_match_in_before,
        best_match_length,
        i,
        index_in_after,
        index_in_before,
        j,
        len,
        locations_in_after,
        looking_for,
        match,
        match_length_at,
        new_match_length,
        new_match_length_at,
        ref,
        ref1;
      best_match_in_before = start_in_before;
      best_match_in_after = start_in_after;
      best_match_length = 0;
      match_length_at = {};
      for (
        index_in_before = i = ref = start_in_before, ref1 = end_in_before;
        ref <= ref1 ? i < ref1 : i > ref1;
        index_in_before = ref <= ref1 ? ++i : --i
      ) {
        new_match_length_at = {};
        looking_for = before_tokens[index_in_before];
        locations_in_after = index_of_before_locations_in_after_tokens[looking_for];
        for (j = 0, len = locations_in_after.length; j < len; j++) {
          index_in_after = locations_in_after[j];
          if (index_in_after < start_in_after) {
            continue;
          }
          if (index_in_after >= end_in_after) {
            break;
          }
          if (match_length_at[index_in_after - 1] == null) {
            match_length_at[index_in_after - 1] = 0;
          }
          new_match_length = match_length_at[index_in_after - 1] + 1;
          new_match_length_at[index_in_after] = new_match_length;
          if (new_match_length > best_match_length) {
            best_match_in_before = index_in_before - new_match_length + 1;
            best_match_in_after = index_in_after - new_match_length + 1;
            best_match_length = new_match_length;
          }
        }
        match_length_at = new_match_length_at;
      }
      if (best_match_length !== 0) {
        match = new Match(
          best_match_in_before,
          best_match_in_after,
          best_match_length
        );
      }
      return match;
    };
    recursively_find_matching_blocks = function (
      before_tokens,
      after_tokens,
      index_of_before_locations_in_after_tokens,
      start_in_before,
      end_in_before,
      start_in_after,
      end_in_after,
      matching_blocks
    ) {
      var match;
      match = find_match(
        before_tokens,
        after_tokens,
        index_of_before_locations_in_after_tokens,
        start_in_before,
        end_in_before,
        start_in_after,
        end_in_after
      );
      if (match != null) {
        if (
          start_in_before < match.start_in_before &&
          start_in_after < match.start_in_after
        ) {
          recursively_find_matching_blocks(
            before_tokens,
            after_tokens,
            index_of_before_locations_in_after_tokens,
            start_in_before,
            match.start_in_before,
            start_in_after,
            match.start_in_after,
            matching_blocks
          );
        }
        matching_blocks.push(match);
        if (
          match.end_in_before <= end_in_before &&
          match.end_in_after <= end_in_after
        ) {
          recursively_find_matching_blocks(
            before_tokens,
            after_tokens,
            index_of_before_locations_in_after_tokens,
            match.end_in_before + 1,
            end_in_before,
            match.end_in_after + 1,
            end_in_after,
            matching_blocks
          );
        }
      }
      return matching_blocks;
    };
    create_index = function (p) {
      var i, idx, index, len, ref, token;
      if (p.find_these == null) {
        throw new Error("params must have find_these key");
      }
      if (p.in_these == null) {
        throw new Error("params must have in_these key");
      }
      index = {};
      ref = p.find_these;
      for (i = 0, len = ref.length; i < len; i++) {
        token = ref[i];
        index[token] = [];
        idx = p.in_these.indexOf(token);
        while (idx !== -1) {
          index[token].push(idx);
          idx = p.in_these.indexOf(token, idx + 1);
        }
      }
      return index;
    };
    find_matching_blocks = function (before_tokens, after_tokens) {
      var index_of_before_locations_in_after_tokens, matching_blocks;
      matching_blocks = [];
      index_of_before_locations_in_after_tokens = create_index({
        find_these: before_tokens,
        in_these: after_tokens
      });
      return recursively_find_matching_blocks(
        before_tokens,
        after_tokens,
        index_of_before_locations_in_after_tokens,
        0,
        before_tokens.length,
        0,
        after_tokens.length,
        matching_blocks
      );
    };
    calculate_operations = function (before_tokens, after_tokens) {
      var action_map,
        action_up_to_match_positions,
        i,
        index,
        is_single_whitespace,
        j,
        last_op,
        len,
        len1,
        match,
        match_starts_at_current_position_in_after,
        match_starts_at_current_position_in_before,
        matches,
        op,
        operations,
        position_in_after,
        position_in_before,
        post_processed;
      if (before_tokens == null) {
        throw new Error("before_tokens?");
      }
      if (after_tokens == null) {
        throw new Error("after_tokens?");
      }
      position_in_before = position_in_after = 0;
      operations = [];
      action_map = {
        "false,false": "replace",
        "true,false": "insert",
        "false,true": "delete",
        "true,true": "none"
      };
      matches = find_matching_blocks(before_tokens, after_tokens);
      matches.push(new Match(before_tokens.length, after_tokens.length, 0));
      for (index = i = 0, len = matches.length; i < len; index = ++i) {
        match = matches[index];
        match_starts_at_current_position_in_before =
          position_in_before === match.start_in_before;
        match_starts_at_current_position_in_after =
          position_in_after === match.start_in_after;
        action_up_to_match_positions =
          action_map[
            [
              match_starts_at_current_position_in_before,
              match_starts_at_current_position_in_after
            ].toString()
          ];
        if (action_up_to_match_positions !== "none") {
          operations.push({
            action: action_up_to_match_positions,
            start_in_before: position_in_before,
            end_in_before:
              action_up_to_match_positions !== "insert"
                ? match.start_in_before - 1
                : void 0,
            start_in_after: position_in_after,
            end_in_after:
              action_up_to_match_positions !== "delete"
                ? match.start_in_after - 1
                : void 0
          });
        }
        if (match.length !== 0) {
          operations.push({
            action: "equal",
            start_in_before: match.start_in_before,
            end_in_before: match.end_in_before,
            start_in_after: match.start_in_after,
            end_in_after: match.end_in_after
          });
        }
        position_in_before = match.end_in_before + 1;
        position_in_after = match.end_in_after + 1;
      }
      post_processed = [];
      last_op = {
        action: "none"
      };
      is_single_whitespace = function (op) {
        if (op.action !== "equal") {
          return false;
        }
        if (op.end_in_before - op.start_in_before !== 0) {
          return false;
        }
        return /^\s$/.test(
          before_tokens.slice(op.start_in_before, +op.end_in_before + 1 || 9e9)
        );
      };
      for (j = 0, len1 = operations.length; j < len1; j++) {
        op = operations[j];
        if (
          (is_single_whitespace(op) && last_op.action === "replace") ||
          (op.action === "replace" && last_op.action === "replace")
        ) {
          last_op.end_in_before = op.end_in_before;
          last_op.end_in_after = op.end_in_after;
        } else {
          post_processed.push(op);
          last_op = op;
        }
      }
      return post_processed;
    };
    consecutive_where = function (start, content, predicate) {
      var answer, i, index, last_matching_index, len, token;
      content = content.slice(start, +content.length + 1 || 9e9);
      last_matching_index = void 0;
      for (index = i = 0, len = content.length; i < len; index = ++i) {
        token = content[index];
        answer = predicate(token);
        if (answer === true) {
          last_matching_index = index;
        }
        if (answer === false) {
          break;
        }
      }
      if (last_matching_index != null) {
        return content.slice(0, +last_matching_index + 1 || 9e9);
      }
      return [];
    };
    wrap = function (tag, content) {
      var length, non_tags, position, rendering, tags;
      rendering = "";
      position = 0;
      length = content.length;
      while (true) {
        if (position >= length) {
          break;
        }
        non_tags = consecutive_where(position, content, isnt_tag);
        position += non_tags.length;
        if (non_tags.length !== 0) {
          rendering += `<${tag}>${non_tags.join("")}</${tag}>`;
        }
        if (position >= length) {
          break;
        }
        tags = consecutive_where(position, content, is_tag);
        position += tags.length;
        rendering += tags.join("");
      }
      return rendering;
    };
    op_map = {
      equal: function (op, before_tokens, after_tokens) {
        return before_tokens
          .slice(op.start_in_before, +op.end_in_before + 1 || 9e9)
          .join("");
      },
      insert: function (op, before_tokens, after_tokens) {
        var val;
        val = after_tokens.slice(op.start_in_after, +op.end_in_after + 1 || 9e9);
        return wrap("ins", val);
      },
      delete: function (op, before_tokens, after_tokens) {
        var val;
        val = before_tokens.slice(op.start_in_before, +op.end_in_before + 1 || 9e9);
        return wrap("del", val);
      }
    };
    op_map.replace = function (op, before_tokens, after_tokens) {
      return (
        op_map.insert(op, before_tokens, after_tokens) +
        op_map.delete(op, before_tokens, after_tokens)
      );
    };
    render_operations = function (before_tokens, after_tokens, operations) {
      var i, len, op, rendering;
      rendering = "";
      for (i = 0, len = operations.length; i < len; i++) {
        op = operations[i];
        rendering += op_map[op.action](op, before_tokens, after_tokens);
      }
      return rendering;
    };
    diff = function (before, after, level) {
      var ops, tok = level === "sentence" ? sentence_tokens : html_to_tokens;
      if (before === after) {
        return before;
      }
      before = tok(before);
      after = tok(after);
      ops = calculate_operations(before, after);
      return render_operations(before, after, ops);
    };
    diff.html_to_tokens = html_to_tokens;
    diff.find_matching_blocks = find_matching_blocks;
    find_matching_blocks.find_match = find_match;
    find_matching_blocks.create_index = create_index;
    diff.calculate_operations = calculate_operations;
    diff.render_operations = render_operations;
    // Nivel «frase»: las etiquetas siguen siendo un token y el texto entre etiquetas se parte por frases.
    var sentence_tokens = function (html) {
      var out = [];
      html.split(/(<[^>]+>)/).forEach(function (t) {
        if (!t) return;
        if (is_tag(t)) { out.push(t); return; }
        (t.match(/[^.;:]+[.;:]*\s*|\s+/g) || [t]).forEach(function (p) { out.push(p); });
      });
      return out;
    };
    /* ── Comparación por bloques ──
       El texto del BOE es una lista de párrafos, tablas y notas al pie (dentro de <blockquote>). Primero se empareja cada
       bloque con su versión anterior y solo se comparan palabras entre bloques emparejados; el que no tiene pareja sale
       entero como añadido o borrado. Así un apartado suprimido no se mezcla con la nota de reforma que ocupa su lugar. */
    var CONTAINER = /^(blockquote|div|section)$/i, VOID = /^(br|img|hr|col|wbr|input)$/i;
    // Devuelve [{open}|{close}|{leaf}] o null si las etiquetas no cuadran.
    var parse_blocks = function (html) {
      var items = [], stack = [], inner = [], buf = '', leafTag = '';
      var flush = function () {
        if (buf.trim()) {
          items.push({ type: 'leaf', html: buf.trim(), tag: leafTag, path: stack.map(function (c) { return c.html; }) });
        }
        buf = ''; leafTag = '';
      };
      var parts = html.split(/(<[^>]+>)/);
      for (var i = 0; i < parts.length; i++) {
        var t = parts[i];
        if (!t) continue;
        var m = /^<(\/?)([\w:-]+)[^>]*?(\/?)>$/.exec(t);
        if (!m) { buf += t; continue; }
        var close = m[1] === '/', name = m[2].toLowerCase(), single = m[3] === '/' || VOID.test(name);
        if (inner.length) {
          buf += t;
          if (close) { if (inner.pop() !== name) return null; if (!inner.length) flush(); }
          else if (!single) inner.push(name);
        } else if (CONTAINER.test(name) && !single) {
          flush();
          if (close) {
            var c = stack.pop();
            if (!c || c.name !== name) return null;
            items.push({ type: 'close', html: t, depth: stack.length });
          } else {
            stack.push({ name: name, html: t });
            items.push({ type: 'open', html: t, depth: stack.length });
          }
        } else if (close) {
          return null;
        } else {
          if (!single && /^(p|table|ul|ol|dl|pre|h[1-6])$/.test(name)) flush();
          if (!buf.trim()) leafTag = name;
          buf += t;
          if (!single) inner.push(name);
        }
      }
      if (inner.length || stack.length) return null;
      flush();
      return items;
    };
    var describe = function (leaf) {
      var text = leaf.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      var words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
      var main = words.filter(function (w) { return w.length > 3 || /\d/.test(w); });
      leaf.key = leaf.html.replace(/\s+/g, ' ');
      leaf.note = /^<p\b[^>]*\bclass="nota_pie/.test(leaf.html);
      leaf.ref = leaf.note ? (text.match(/BOE-[A-Z]-\d{4}-\d+/g) || []).join() : '';
      leaf.bag = new Map();
      leaf.size = 0;
      (main.length ? main : words).forEach(function (w) { leaf.bag.set(w, (leaf.bag.get(w) || 0) + 1); leaf.size++; });
      return leaf;
    };
    // Parecido entre dos bloques: 0 si no son el mismo; más de 1 si son idénticos.
    var similarity = function (a, b) {
      if (a.key === b.key) return 1.5;
      if (a.tag !== b.tag || a.note !== b.note || a.ref !== b.ref) return 0;
      var small = Math.min(a.size, b.size), big = Math.max(a.size, b.size), common = 0;
      if (!small) return 0;
      a.bag.forEach(function (n, w) { common += Math.min(n, b.bag.get(w) || 0); });
      var s = 2 * common / (small + big);
      // Un párrafo al que solo se le añade o quita texto sigue siendo el mismo aunque cambie mucho de tamaño.
      if (small >= 8 && common / small >= 0.85) s = Math.max(s, 0.6);
      return s >= (a.note ? 0.7 : a.tag === 'table' ? 0.3 : 0.5) ? s : 0;
    };
    // Emparejamiento en orden que maximiza el parecido total. Devuelve, por cada bloque nuevo, el índice del antiguo o -1.
    var pair_leaves = function (a, b) {
      var pair = new Array(b.length).fill(-1), lo = 0, ea = a.length, eb = b.length, i, j;
      while (lo < ea && lo < eb && a[lo].key === b[lo].key) { pair[lo] = lo; lo++; }
      while (ea > lo && eb > lo && a[ea - 1].key === b[eb - 1].key) pair[--eb] = --ea;
      var n = ea - lo, m = eb - lo, w = m + 1;
      if (!n || !m) return pair;
      var sim = new Float32Array((n + 1) * w), best = new Float32Array((n + 1) * w);
      for (i = n - 1; i >= 0; i--) {
        for (j = m - 1; j >= 0; j--) {
          var s = sim[i * w + j] = similarity(a[lo + i], b[lo + j]);
          best[i * w + j] = Math.max(best[(i + 1) * w + j], best[i * w + j + 1], s ? s + best[(i + 1) * w + j + 1] : 0);
        }
      }
      for (i = 0, j = 0; i < n && j < m;) {
        var here = best[i * w + j];
        if (here === best[(i + 1) * w + j]) i++;
        else if (here === best[i * w + j + 1]) j++;
        else { pair[lo + j] = lo + i; i++; j++; }
      }
      return pair;
    };
    diff.blocks = function (before, after, level) {
      if (before === after) return before;
      var old_items = parse_blocks(before), new_items = parse_blocks(after);
      if (!old_items || !new_items) return diff(before, after, level);
      var is_leaf = function (x) { return x.type === 'leaf'; };
      var olds = old_items.filter(is_leaf).map(describe), news = new_items.filter(is_leaf).map(describe);
      var pair = pair_leaves(olds, news);
      var mark = function (tag, leaf) { return wrap(tag, html_to_tokens(leaf.html)); };
      var out = [], next_old = 0, k = 0, depth = 0;
      // Los borrados pendientes se colocan en el primer hueco de su mismo nivel (texto fuera del recuadro, notas dentro).
      var flush_deleted = function (limit, force) {
        while (next_old < limit) {
          var leaf = olds[next_old], level_of = leaf.path.length;
          if (!force && (level_of ? !depth : depth)) return;
          var html = mark('del', leaf);
          if (level_of && !depth) {
            // Sin recuadro en la versión nueva: se conserva el de la antigua, compartido por los borrados seguidos.
            var path = leaf.path.join('');
            while (next_old + 1 < limit && olds[next_old + 1].path.join('') === path) html += '\n' + mark('del', olds[++next_old]);
            html = path + html + leaf.path.map(function (o) { return '</' + /^<([\w:-]+)/.exec(o)[1] + '>'; }).reverse().join('');
          }
          out.push(html);
          next_old++;
        }
      };
      var limit_from = function (from) {
        for (var i = from; i < pair.length; i++) if (pair[i] >= 0) return pair[i];
        return olds.length;
      };
      new_items.forEach(function (item) {
        var limit = limit_from(k);
        if (item.type !== 'leaf') {
          flush_deleted(limit, false);
          out.push(item.html);
          depth = item.depth;
          return;
        }
        var o = pair[k];
        flush_deleted(limit, o >= 0);
        if (o < 0) out.push(mark('ins', item));
        else {
          out.push(olds[o].key === item.key ? item.html : diff(olds[o].html, item.html, level));
          next_old = o + 1;
        }
        k++;
      });
      flush_deleted(olds.length, true);
      return out.join('\n');
    };
  globalThis.__otdBoeDiff = diff;
})();
