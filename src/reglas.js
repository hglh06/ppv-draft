// Reglamento oficial de la temporada, con los valores que estan en la configuracion
// (puntos, espacios del roster, sobrecosto de repetidos, monedas, etc.), para que siempre este al dia.
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]))
const n = (v, d) => (v === null || v === undefined || v === "" ? d : v)
const pl = (k, one, many) => `${k} ${k === 1 ? one : many}`

// sobrecosto mas comun entre los Pokemon que se pueden repetir
function surcharge(P) {
  const c = {}
  Object.values(P.COPIES || {}).forEach(x => { if (x.max > 1 && x.surcharge) c[x.surcharge] = (c[x.surcharge] || 0) + 1 })
  const best = Object.entries(c).sort((a, b) => b[1] - a[1])[0]
  return best ? +best[0] : null
}

// "de martes a jueves" o "los lunes y viernes"
function shopDays(days) {
  const N = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"], d = [...new Set(days)].filter(x => x >= 1 && x <= 7).sort((a, b) => a - b)
  if (d.length >= 3 && d.every((x, i) => !i || x === d[i - 1] + 1)) return `de ${N[d[0] - 1]} a ${N[d[d.length - 1] - 1]}`
  const w = d.map(x => N[x - 1] + (x >= 6 ? "s" : "")); return "los " + (w.length === 1 ? w[0] : w.slice(0, -1).join(", ") + " y " + w[w.length - 1])
}
function chapters(P) {
  const R = P.RULES || {}
  const pts = n(R.max_points, 90), roster = n(R.roster_size, 10), slots = Math.min(n(R.draft_slots, roster), roster)
  const sur = surcharge(P), slotPrice = R.extra_slot_price, faints = n(R.rest_after_faints, 10)
  const loss2 = n(R.coins_per_series_loss, 2), loss1 = n(R.coins_loss_close, 1)
  const general = R.season_format !== "conferences", confs = (P.CKEYS || []).map(k => P.CONF?.[k]?.name).filter(Boolean)
  const tiers = (R.pred_coin_tiers || []).slice().sort((a, b) => b.pct - a.pct)
  const B = s => `<b>${s}</b>`
  return [
    { t: "Generalidades de la liga", a: [
      general
        ? `Los equipos inscritos se reparten en ${confs.length >= 2 ? `dos conferencias, ${esc(confs[0])} y ${esc(confs[1])}` : "conferencias"}, pero la tabla es ${B("una sola y general")}: cada equipo juega contra equipos de todas las conferencias. Cada semana cada equipo enfrenta a un rival distinto según el calendario oficial, que se publica completo antes de la semana 1.`
        : `Los equipos se reparten en conferencias y cada conferencia tiene su propia tabla. Cada semana cada equipo enfrenta a un rival distinto según el calendario oficial, que se publica completo antes de la semana 1.`,
      `La inscripción cuesta ${B("$350 MXN")}. Sin pago no hay lugar en el draft.`,
      `El formato es VGC (dobles) con el reglamento vigente de Pokémon Champions, salvo lo que indique este documento.`,
      `Todos los combates se juegan con ${B("Open Team Sheet")}.`,
      `Cada serie ganada suma ${n(R.points_win, 3)} puntos en la tabla y cada serie perdida suma ${n(R.points_loss, 0)}.`,
      `Al terminar la temporada regular se juega la postemporada. El número de equipos que clasifican se anuncia al cerrar las inscripciones.`,
      { p: `Si hay empate en la tabla, se desempata en este orden:`, ol: ["Diferencia de games ganados contra games perdidos.", "Enfrentamiento directo entre los equipos empatados."] },
      `Toda la temporada se lleva en esta página: draft, rosters, cambios, team sheets, resultados, pronósticos y Emporio.`,
    ] },
    { t: "El draft", a: [
      `El orden del draft se decide por rifa el viernes 4 de diciembre, al cerrar las inscripciones.`,
      `El draft es el sábado 5 de diciembre a las 4:00 PM (hora CDMX), en la sala de draft de la página. Se juega en serpiente: las rondas impares van en el orden de la rifa y las pares al revés.`,
      `Cada entrenador tiene ${B(`${pts} puntos`)} para armar su equipo y no puede rebasarlos por ningún motivo.`,
      slots < roster
        ? `El roster es de máximo ${B(`${roster} Pokémon`)}, pero en el draft solo se eligen ${B(slots)}. ${roster - slots === 1 ? `El espacio ${roster} empieza bloqueado y se desbloquea` : `Los otros ${roster - slots} espacios empiezan bloqueados y se desbloquean`} en el Emporio${slotPrice != null ? ` por ${B(pl(slotPrice, "moneda", "monedas"))}` : ""}. Cada entrenador debe draftear hasta quedarse sin puntos o completar sus ${slots}.`
        : `El roster es de máximo ${B(`${roster} Pokémon`)}. Cada entrenador debe draftear hasta quedarse sin puntos o completar sus ${roster}.`,
      `Cada Pokémon tiene el valor que marca la tierlist oficial de la temporada (publicada el 2 de diciembre, con los ajustes de los parches 0.01 y 0.02). Los valores al día están en la Pokédex de esta página.`,
      R.allow_duplicates === false ? `No hay Pokémon repetidos: cada Pokémon solo puede estar en un equipo.` : { p: `Pokémon repetidos:`, ul: [
        `Cada Pokémon puede estar en máximo 2 equipos: el original y ${B("1 copia")}.`,
        `Cada equipo puede tener máximo ${B(pl(n(R.max_copies_per_team, 1), "Pokémon repetido", "Pokémon repetidos"))}.`,
        `La copia cuesta ${B(`${sur ?? 15} puntos más`)} que su valor y aparece como shiny en la página.`,
        `Las ${B("Megas no se pueden duplicar")}.`,
        `La misma regla aplica en el draft y en free agency. Los repetidos ${B("no se pueden tradear")} con otros entrenadores: solo se pueden soltar, y quien suelta uno tiene que esperar ${B("una semana entera")} para agarrar otro repetido.`,
      ] },
    ] },
    { t: "Cronograma semanal", a: [
      { p: `Cada semana de la temporada regular sigue este calendario (hora CDMX). La semana 1 arranca el lunes 7 de diciembre.`, table: [
        ["Lunes", "Se publican los resultados de la semana anterior y arranca la nueva jornada."],
        ["Noche de lunes a martes", "Primera tanda de cambios con FA (waivers)."],
        ["Noche de martes a miércoles", "Segunda tanda de waivers, para quien quiera hacer más cambios."],
        ["Miércoles a viernes 11:59 PM", "Cada equipo sube su team sheet en la página."],
        ["Sábado y domingo", "Días oficiales para jugar la serie: desde el sábado en la mañana hasta el domingo."],
        ["Al terminar la serie", "El ganador da de alta la victoria en la página."],
      ] },
      `Se puede jugar antes del sábado si los dos entrenadores están de acuerdo y ya presionaron "Listo para jugar".`,
    ] },
    { t: "Cambios con FA y trades", a: [
      `Cada entrenador tiene un máximo de ${B(`${n(R.max_fa, 10)} cambios con FA`)} en la temporada y trades ilimitados con otros entrenadores.`,
      `Los cambios con FA funcionan por waivers. El orden inicial de waivers es el inverso al orden del draft.`,
      `Los cambios se solicitan en la página y se procesan en dos tandas por semana: la noche de lunes a martes y la noche de martes a miércoles.`,
      `Se puede soltar un Pokémon sin agarrar otro (botón "Soltar" en el roster). Lo aprueba el comisionado, no gasta cambios con FA y no mueve tu lugar en waivers.`,
      `Al terminar el draft hay un periodo de gracia para pedir cambios con FA o trades sin que cuenten como cambio.`,
      `Un trade no puede tener más de ${n(R.trade_max_diff, 3)} puntos de diferencia entre lo que da cada equipo. Una oferta puede incluir más de un Pokémon. Lo aceptan los dos entrenadores y lo aprueba el comisionado.`,
      `Un Pokémon que llega por trade debe quedarse en el equipo al menos dos semanas completas.`,
      `Ningún equipo puede pasarse de sus espacios de roster con un cambio o un trade${slots < roster ? `: sin el espacio extra del Emporio, el tope es de ${slots}` : ""}.`,
      `Los equipos que ya no pueden pasar a postemporada no pueden hacer cambios con FA ni trades.`,
      `No hay cambios con FA ni trades después de la temporada regular.`,
    ] },
    { t: "Team sheets y combates semanales", a: [
      `De los Pokémon del roster, cada semana se eligen 6 para la serie. Cada semana se pueden cambiar EVs, IVs, naturaleza, habilidad, movimientos y objeto.`,
      { p: `Cada equipo sube su team sheet en su serie dentro de la página, del miércoles al viernes a las 11:59 PM. Se sube de una de estas formas:`, ul: ["El paste de Pokémon Showdown.", "Una imagen del equipo en Pokémon Champions."] },
      `Las cartas de Información solo dan la información que dice cada carta; no dan prórroga para subir el team sheet.`,
      `Cuando su equipo está listo, cada entrenador presiona "Listo para jugar" desde su cuenta. Cuando los dos lo presionan, los dos team sheets se hacen visibles y ya no se pueden editar. Si un entrenador cambia su team sheet antes de eso, su "Listo" se quita.`,
      `Los combates son al mejor de ${n(R.best_of, 3)} (Bo${n(R.best_of, 3)}): gana quien llegue primero a ${Math.ceil(n(R.best_of, 3) / 2)} victorias.`,
      `Los combates se juegan en Pokémon Showdown o en Pokémon Champions, siempre que alguno de los dos o un tercero pueda grabar las partidas y compartirlas con el comisionado.`,
      `Si alguno de los dos no puede jugar el fin de semana por fuerza mayor, debe avisar al comisionado, que decide si la serie se reprograma antes o después según las circunstancias y la disponibilidad del rival.`,
      `Si hay una desconexión durante una partida en Switch, se informa al comisionado y él decide cómo se valida.`,
      { p: `El ganador da de alta la victoria en la página con:`, ul: ["La repetición de cada partida.", "El desempeño de todos los Pokémon de los dos equipos: en qué partidas entró cada uno, cuántos KOs hizo y si se debilitó (faint)."],
        after: `La única excepción es cuando la grabación de una partida en Switch la tiene quien perdió: entonces le toca a él entregarla. Si no la entrega, recibe una descalificación.` },
      R.rest_enabled === false ? null : `Un Pokémon que está descansando no puede jugar la serie. La página no deja registrar una serie con un Pokémon que descansa.`,
    ] },
    { t: "Mecánicas de temporada", a: [
      R.rest_enabled === false ? null : { h: "Descanso" },
      R.rest_enabled === false ? null : `Cuando un Pokémon suma ${B(`${faints} faints`)}, se va a descansar y se pierde la siguiente serie de su equipo. Después vuelve con el contador en 0.`,
      R.rest_enabled === false ? null : `El contador también vuelve a 0 si el Pokémon cambia de equipo. Los faints de postemporada no cuentan.`,
      R.rest_enabled === false ? null : `Un Pokémon que tiene que descansar puede salvarse con una ${B("Poción")} del Emporio: juega normal y su contador vuelve a 0.`,
      { h: "Monedas" },
      ...(n(R.coins_per_series_win, 0) ? [`Cada serie ganada en la temporada regular da ${B(pl(n(R.coins_per_series_win, 0), "moneda", "monedas"))}, sea 2-0 o 2-1.`] : []),
      `Cada serie perdida en la temporada regular da monedas según el marcador: perder ${B(`2-0 da ${pl(loss2, "moneda", "monedas")}`)} y perder ${B(`2-1 da ${pl(loss1, "moneda", "monedas")}`)}. Las monedas se suman solas cuando se aprueba el resultado.`,
      `También se ganan monedas con los pronósticos. Las monedas solo sirven en el Emporio.`,
      { h: "Emporio" },
      `El Emporio es la tienda de la liga. Los sobres se compran a ciegas: eliges el tipo y el tier, y te toca una carta al azar de ese tipo y tier. Los precios están en el Emporio de la página.${(R.card_shop_days || []).length ? ` Los sobres solo se venden ${B(shopDays(R.card_shop_days))} (hora CDMX).` : ""}`,
      `El Emporio también vende la ${B("Poción")}${R.revive_price != null ? ` (${pl(R.revive_price, "moneda", "monedas")})` : ", al precio que fije el comisionado"}${slots < roster ? ` y el ${B(`espacio ${roster} del roster`)}${slotPrice != null ? ` por ${B(pl(slotPrice, "moneda", "monedas"))}` : ""} (una vez por equipo). Con el espacio extra se puede fichar un agente libre más o recibir un trade de más` : ""}.`,
      { h: "Tarjetas" },
      `Hay cartas de 5 tipos (Información, Limitar al rival, Ventaja propia, Mercado y Caos) y 3 tiers (I básica, II intermedia, III dura). Lo que hace cada carta está en el catálogo del Emporio.`,
      `Cada equipo empieza la temporada con ${pl(n(R.cards_starting, 2), "carta básica", "cartas básicas")}. Se pueden tener máximo ${B(pl(n(R.cards_max_hand, 3), "carta en la mano", "cartas en la mano"))} y usar máximo ${B("1 carta por jornada")}.`,
      `Todos ven el tipo y el tier de las cartas de cada equipo, boca abajo. La carta se revela cuando se usa; quien la usa avisa a su rival, y si es de Caos, a toda la liga.`,
      { h: "Pronósticos" },
      `Cada entrenador elige quién gana las series de la jornada que quiera y luego hace lock in para fijarlas. Hay que hacer lock in antes del jueves a las 12:00 a.m. (hora del centro de México) de cada semana; después del lock in ya no se pueden cambiar. Los pronósticos de los demás se ven cuando termina cada serie.`,
      R.pred_coins_enabled && tiers.length
        ? { p: `Al terminar la jornada, cada equipo cobra monedas según el porcentaje de pronósticos que acertó (la serie propia no cuenta). Para cobrar hay que pronosticar al menos ${n(R.pred_min_picks, 1)} series:`, ul: tiers.map(x => `${x.pct}% o más de aciertos: ${pl(x.coins, "moneda", "monedas")}.`) }
        : `Al terminar la jornada, cada equipo cobra monedas según el porcentaje de pronósticos que acertó; la serie propia no cuenta. Los porcentajes, las monedas de cada rango y el mínimo de pronósticos para cobrar se anuncian antes de comenzar la liga.`,
    ] },
    { t: "Descalificaciones", a: [
      { p: `Una descalificación (DQ) no suma puntos en la tabla y cuenta como -1 en la diferencia de games. Recibe una DQ quien:`, ul: [
        "No muestre interés en programar su serie semanal (lo decide el comisionado, sin apelación).",
        "No comparta la repetición de su serie.",
        "No registre el desempeño de los Pokémon de la serie (salvo que el rival no haya compartido la repetición).",
      ] },
    ] },
    { t: "Postemporada", a: [
      `La postemporada se juega en bracket. El número de equipos que clasifican y el formato del bracket se anuncian al cerrar las inscripciones.`,
      `Las series de postemporada son al mejor de 3 (Bo3) y la final al mejor de 5 (Bo5).`,
      `En postemporada no cuentan los faints para el descanso ni se ganan monedas por perder.`,
    ] },
  ]
}

function block(x) {
  if (typeof x === "string") return `<p>${x}</p>`
  let h = `<p>${x.p}</p>`
  if (x.ol) h += `<ol>${x.ol.map(i => `<li>${i}</li>`).join("")}</ol>`
  if (x.ul) h += `<ul>${x.ul.map(i => `<li>${i}</li>`).join("")}</ul>`
  if (x.table) h += `<div class="rl-table">${x.table.map(([a, b]) => `<div class="rl-row"><b>${a}</b><span>${b}</span></div>`).join("")}</div>`
  if (x.after) h += `<p>${x.after}</p>`
  return h
}

export function renderRules(P) {
  const host = document.getElementById("rulesBody"); if (!host) return
  const caps = chapters(P); let art = 0
  document.getElementById("rulesToc").innerHTML = caps.map((c, i) => `<a href="#reglas" data-cap="${i}">${i + 1}. ${esc(c.t)}</a>`).join("")
  host.innerHTML = caps.map((c, i) => `<section class="rl-cap" id="rl-cap-${i}"><h2><span>Capítulo ${i + 1}</span>${esc(c.t)}</h2>${c.a.filter(Boolean).map(x => {
    if (x.h) return `<h3>${esc(x.h)}</h3>`
    art++
    return `<div class="rl-art"><span class="rl-n">Art. ${art}</span><div>${block(x)}</div></div>`
  }).join("")}</section>`).join("") + `<p class="rl-end">Todas las reglas de este documento pueden cambiar de inmediato si el comisionado sospecha un uso inadecuado de ellas.</p>`
}

export function setupRules(P) {
  document.getElementById("rulesToc")?.addEventListener("click", e => {
    const a = e.target.closest("[data-cap]"); if (!a) return
    e.preventDefault(); document.getElementById("rl-cap-" + a.dataset.cap)?.scrollIntoView({ behavior: "smooth", block: "start" })
  })
}
