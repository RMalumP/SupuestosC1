# -*- coding: utf-8 -*-
"""
JUNTAR DOS VERSIONES DEL MENÚ O DE LAS NORMAS  (sin ventana)
════════════════════════════════════════════════════════════
Cuando «datos/supuestos-datos.js» o «datos/normas-datos.js» se cambian en dos sitios a la vez
(la web y el ordenador, por ejemplo), aquí se juntan los dos cambios en vez de elegir uno.

Se comparan las dos versiones con la de partida: lo que solo ha cambiado una se queda; si las
dos han cambiado lo mismo de forma distinta gana la mía («mio») y se dice en la lista de choques.
Lo usa el editor de la web. Sin dependencias.
"""
import apartados_datos
import normas_enlaces
import novedades_datos
import menu_datos
import respuestas_datos

_NADA = object()


def _orden(base, suyo, mio):
    """Orden final de las claves: el de quien lo haya cambiado, con lo nuevo del otro en su sitio."""
    comunes = set(base) & set(suyo) & set(mio)

    def cambia(lista):
        return [k for k in lista if k in comunes] != [k for k in base if k in comunes]

    guia, otro = (mio, suyo) if cambia(mio) else (suyo, mio)
    orden = list(guia)
    for i, k in enumerate(otro):
        if k in orden:
            continue
        anterior = next((x for x in reversed(otro[:i]) if x in orden), None)
        orden.insert(orden.index(anterior) + 1 if anterior is not None else 0, k)
    return orden, cambia(mio) and cambia(suyo) and _comunes(suyo, comunes) != _comunes(mio, comunes)


def _comunes(lista, comunes):
    return [k for k in lista if k in comunes]


def listas(base, suyo, mio, clave, nombre=None):
    """Junta tres versiones de una lista de fichas (diccionarios). Devuelve (lista, choques)."""
    nombre = nombre or (lambda f: str(f.get(clave)))
    b, s, m = ({f[clave]: f for f in x} for x in (base, suyo, mio))
    orden, desorden = _orden(list(b), list(s), list(m))
    choques = ["el orden"] if desorden else []
    salida = []
    for k in orden:
        if k in b and (k not in s or k not in m):              # alguien la ha quitado
            queda = s.get(k) or m.get(k)
            if queda is None or queda == b[k]:
                continue
            choques.append("%s: quitado en un sitio y cambiado en el otro (se queda)" % nombre(queda))
            salida.append(dict(queda))
            continue
        if k not in s or k not in m:                           # nueva de uno de los dos
            salida.append(dict(s.get(k) or m.get(k)))
            continue
        antes, ficha = b.get(k, {}), {}
        for campo in list(s[k]) + [c for c in m[k] if c not in s[k]]:
            va, vs, vm = (f.get(campo, _NADA) for f in (antes, s[k], m[k]))
            valor = vs if vm == va else vm
            if vs != va and vm != va and vs != vm:
                choques.append("%s: %s" % (nombre(m[k]), campo))
            if valor is not _NADA:
                ficha[campo] = valor
        salida.append(ficha)
    return salida, choques


def menus(base, suyo, mio):
    """Junta tres textos de supuestos-datos.js. Devuelve (texto, choques)."""
    leidos = [menu_datos.leer(t) for t in (base, suyo, mio)]
    choques = []

    def juntar(partes, clave, nombre):
        lista, malos = listas(*partes, clave, nombre)
        choques.extend(malos)
        return lista

    secciones = juntar([[{"id": s["id"], "titulo": s["titulo"]} for s in m["secciones"]] for m in leidos],
                       "id", lambda f: "sección «%s»" % f["titulo"])
    grupos = juntar([[{"clave": "%s/%s" % (s["id"], g["id"]), "seccion": s["id"], "id": g["id"], "titulo": g["titulo"]}
                      for s in m["secciones"] for g in s["grupos"]] for m in leidos],
                    "clave", lambda f: "grupo «%s»" % f["titulo"])
    fichas = juntar([[f for f in menu_datos.aplanar(m) if f.get("archivo")] for m in leidos],
                    "archivo", lambda f: f["archivo"])
    menu = {"secciones": [dict(s, grupos=[{"id": g["id"], "titulo": g["titulo"], "items": []}
                                          for g in grupos if g["seccion"] == s["id"]]) for s in secciones],
            "examenes": []}
    for f in fichas:
        donde = "examenes" if f.get("seccion") == "examenes" else "%s/%s" % (f.get("seccion"), f.get("grupo"))
        menu_datos.lista_de(menu, donde).append({k: v for k, v in f.items() if k not in ("seccion", "grupo")})
    tres = [apartados_datos.leer(t) for t in (base, suyo, mio)]
    ocultos, _ = listas(*[[{"id": i} for i in a["ocultos"]] for a in tres], "id")
    propios, otros = listas(*[a["propios"] for a in tres], "id", lambda f: "el apartado «%s»" % f["titulo"])
    apartados = {"ocultos": [f["id"] for f in ocultos], "propios": propios}
    return apartados_datos.escribir(menu_datos.escribir_texto(suyo, menu), apartados), choques + [c for c in otros if c != "el orden"]


def normas(base, suyo, mio):
    """Junta tres textos de normas-datos.js. Devuelve (texto, choques)."""
    leidos = [normas_enlaces.leer_texto(t) for t in (base, suyo, mio)]
    lista, choques = listas(*[x[1] for x in leidos], "boe", lambda f: ", ".join(f["siglas"]) or f["boe"])
    manos = [novedades_datos.leer_a_mano(t) for t in (base, suyo, mio)]
    # Las preguntas ya revisadas se juntan una a una: cada editor puede haber mirado unas cuantas
    fichas = [[dict({x: y for x, y in v.items() if x != "revisadas"}, id=k) for k, v in m.items()] for m in manos]
    juntas, otros = listas(*fichas, "id", lambda f: "la novedad %s" % f["id"])
    novedades = {f["id"]: {k: v for k, v in f.items() if k != "id"} for f in juntas}
    for k in dict.fromkeys(list(manos[1]) + list(manos[2])):
        r = novedades_datos.juntar_revisadas(*[(m.get(k) or {}).get("revisadas") for m in manos])
        if r:
            novedades.setdefault(k, {})["revisadas"] = r
    novedades = {k: v for k, v in novedades.items() if v}
    return normas_enlaces.componer(lista, leidos[1][0], novedades), choques + [c for c in otros if c != "el orden"]


def respuestas(base, suyo, mio):
    """Junta tres textos de impugnaciones-datos.js. Devuelve (texto, choques)."""
    leidos = [[dict(v, id=k) for k, v in respuestas_datos.leer_texto(t).items()] for t in (base, suyo, mio)]
    lista, choques = listas(*leidos, "id", lambda f: "la respuesta a la impugnación %s" % f["id"])
    return respuestas_datos.componer({f["id"]: {k: v for k, v in f.items() if k != "id"} for f in lista}), \
        [c for c in choques if c != "el orden"]
