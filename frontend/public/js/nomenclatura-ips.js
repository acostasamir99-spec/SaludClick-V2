export function textoIps(texto) {
    return typeof texto === 'string' ? texto.replace(/\bEPS\b/gi, 'IPS') : texto;
}

export function conservarNombreIps(valor, original) {
    return valor === textoIps(original) ? original : valor;
}

export function textoColumnaIps(campo) {
    return campo.replace(/_eps$/i, '_ips');
}

export function textoInformeIps(campo, valor, registro) {
    if (campo === 'tipo_registro' && typeof valor === 'string') return valor.replace(/_EPS$/, '_IPS');
    if (campo === 'origen' || campo === 'origenes') return textoIps(valor);
    if (campo === 'nombre' && Number(registro.rol_id) === 4) return textoIps(valor);
    return valor;
}
