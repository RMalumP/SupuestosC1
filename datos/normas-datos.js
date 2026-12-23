/* ════════════════════════════════════════════════════════════════
   NORMAS PARA LOS ENLACES AUTOMÁTICOS
   En la motivación de cada respuesta, las citas del tipo «art. 12 de la LGSS»
   se convierten en un enlace al artículo en el BOE (texto consolidado).
   Para añadir otra norma, añade una línea con sus siglas y su identificador
   del BOE (el «BOE-A-…» que sale en la dirección de la norma en boe.es).
   Una cita solo se enlaza si lleva «art.» o «artículo», un número y, a
   continuación (a menos de 45 caracteres), una de las siglas.
════════════════════════════════════════════════════════════════ */
window.NORMAS = [
    { siglas: ["LGSS", "TRLGSS"], boe: "BOE-A-2015-11724" },   // RDL 8/2015, Ley General de la Seguridad Social
    { siglas: ["Constitución", "Constitucion", "CE"], boe: "BOE-A-1978-31229" },   // Constitución Española
    { siglas: ["LPAC", "Ley 39/2015"], boe: "BOE-A-2015-10565" },   // Ley 39/2015, procedimiento administrativo común
    { siglas: ["LRJSP", "Ley 40/2015"], boe: "BOE-A-2015-10566" },   // Ley 40/2015, régimen jurídico del sector público
    { siglas: ["TREBEP"], boe: "BOE-A-2015-11719" },   // RDL 5/2015, Estatuto Básico del Empleado Público
    { siglas: ["LETA", "Ley 20/2007"], boe: "BOE-A-2007-13409" },   // Ley 20/2007, Estatuto del trabajo autónomo
    { siglas: ["ET"], boe: "BOE-A-2015-11430" },   // RDL 2/2015, Estatuto de los Trabajadores
    { siglas: ["RIA", "Real Decreto 84/1996", "RD 84/1996"], boe: "BOE-A-1996-4447" },   // RD 84/1996, inscripción de empresas, afiliación, altas y bajas
    { siglas: ["Orden TAS/2865/2003", "TAS/2865/2003"], boe: "BOE-A-2003-19281" },   // Orden TAS/2865/2003, convenio especial
    { siglas: ["RD 1993/1995", "Real Decreto 1993/1995"], boe: "BOE-A-1995-26716" },   // RD 1993/1995, colaboración de las Mutuas
    { siglas: ["RGR", "RD 1415/2004", "Real Decreto 1415/2004", "Reglamento General de Recaudación"], boe: "BOE-A-2004-11836" },   // RD 1415/2004, Reglamento General de Recaudación
    { siglas: ["Orden PJC/297/2026", "Orden de cotización de 2026", "Orden de cotización"], boe: "BOE-A-2026-7296" },   // Orden PJC/297/2026, por la que se desarrollan las normas legales de cotización a la Seguridad Social
    { siglas: ["RD 2064/1995", "Real Decreto 2064/1995", "Reglamento de cotizacion"], boe: "BOE-A-1996-1579" },
    { siglas: ["LIRPF"], boe: "BOE-A-2006-20764" },
    { siglas: ["RD 148/1996"], boe: "BOE-A-1996-3691" },   // Regula el procedimiento especial para el reintegro de las prestaciones de la Seguridad Social indebidamente percibidas.
    { siglas: ["Ley 36/2011", "LRJS"], boe: "BOE-A-2011-15936" }   // Ley reguladora de la jurisdicción social.
];

/* Novedades legislativas: lo puesto a mano en el editor y las preguntas ya revisadas (Py/novedades_datos.py) */
window.NOVEDADES = {
  "BOE-A-2006-20764": {"solo": true}
};
