const states = {
    PENDIENTE: ['Solicitud recibida', 0], DOCUMENTADA: ['Pendiente de validación', 0],
    APROBADA: ['Pedido aceptado', 1], AUTORIZADA: ['Pedido aceptado', 1],
    ASIGNADA: ['Pedido aceptado', 1], PREPARANDO: ['En preparación', 2],
    PREPARADA: ['En preparación', 2], LISTA: ['Listo para entrega', 2],
    EN_REPARTO: ['En ruta', 3], ENTREGADA: ['Entregado', 4],
    PARCIAL: ['Entrega parcial'], RECHAZADA: ['Rechazado'],
    CANCELADA: ['Cancelado']
};
const closed = new Set(['ENTREGADA', 'RECHAZADA', 'CANCELADA']);
export const pedidoEstado = order => order.estado_dispensacion || order.estado;
export const pedidoActivo = order => !closed.has(pedidoEstado(order));
export const pedidoEtiqueta = order => {
    const state = pedidoEstado(order);
    const current = avanceEntrega(order);
    return (order.solo_formula && dashboardStages[current]?.[0]) || states[state]?.[0] || state || 'Estado no disponible';
};
export const constanciaUrl = (order, source) => order.tipo_entrega === 'DOMICILIO' && Number.isSafeInteger(order.id)
    ? '/pages/constancia-entrega.html?solicitud=' + order.id + (source === 'historial' ? '&desde=historial' : '') : null;

const dashboardStages = [
    ['Recibido', 'file-medical'], ['Preparado', 'box'], ['Enviado', 'truck'],
    ['En camino', 'truck'], ['Entregado', 'circle-check']
];
const dashboardProgress = {
    PENDIENTE: 0, DOCUMENTADA: 0, APROBADA: 0, AUTORIZADA: 0, ASIGNADA: 0, PREPARANDO: 0,
    PREPARADA: 1, LISTA: 1, ENTREGADA: 4
};
function avanceEntrega(order) {
    const state = pedidoEstado(order);
    return state === 'EN_REPARTO' ? (order.visita_iniciada === true ? 3 : 2) : dashboardProgress[state];
}

export function progress(order, { dashboard = false } = {}) {
    const state = pedidoEstado(order);
    const entrega = dashboard || order.solo_formula;
    const current = entrega ? avanceEntrega(order) : states[state]?.[1];
    if (current === undefined) return null;
    const list = document.createElement('ol');
    list.className = 'patient-stage';
    list.setAttribute('aria-label', 'Etapas del pedido');
    const stages = entrega ? dashboardStages : [
        ['Solicitud recibida', 'file-medical'], ['Pedido aceptado', 'check'],
        ['En preparación', 'box'], ['En ruta', 'truck'], ['Entregado', 'circle-check']
    ];
    stages.forEach(([label, icon], index) => {
        const transit = index === 3 || (entrega && index === 2);
        const inTransit = current === 3 || (entrega && current === 2);
        if (!order.solo_formula && transit && order.tipo_entrega === 'RECOGER' && !inTransit) return;
        const step = document.createElement('li');
        const symbol = document.createElement('i');
        symbol.className = 'fa-solid fa-' + icon;
        symbol.setAttribute('aria-hidden', 'true');
        step.toggleAttribute('data-reached', index <= current);
        if (index === current) step.setAttribute('aria-current', 'step');
        if (index < current) step.setAttribute('aria-label', label + ' · Completada');
        step.append(symbol, label);
        list.append(step);
    });
    return list;
}

export function localDate(value) {
    const stamp = new Date(value);
    if (!value || !Number.isFinite(stamp.getTime())) return '';
    return new Intl.DateTimeFormat('sv-SE', {timeZone: 'America/Bogota'}).format(stamp);
}

export function patientDate(value) {
    return localDate(value) ? new Intl.DateTimeFormat('es-CO', {
        dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota'
    }).format(new Date(value)) : '';
}
