const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const { PDFDocument } = require('pdf-lib');

test('IPS encuentra el trámite asignado sin ruta predeterminada y registra una sola autorización', async () => {
    const patient = { id: 'afiliado-2', eps_id: 'eps-a', documento: '10002', tipo_documento: 'CC', estado: 'activo' };
    const assigned = { id: 10, paciente_id: 2, afiliado_id: patient.id, eps_id: patient.eps_id, cedula: patient.documento, tipo_documento: 'CC' };
    const verifyAssignment = async (_db, pharmacy, order) => {
        if (pharmacy !== 3 || order !== assigned.id) throw Object.assign(new Error('Solicitud fuera de ámbito'), { status: 403 });
    };
    for (const [name, exports] of [
        ['repositories/afiliados-origen.repository', { leer: async () => ({ afiliados: [patient] }) }],
        ['repositories/farmacia-operacion.repository', { createRepository: () => ({ verificarAsignacionEn: verifyAssignment }) }],
        ['config/farmacia-notificaciones', { habilitadas: () => false }]
    ]) {
        const filename = require.resolve('../src/' + name);
        require.cache[filename] = { filename, loaded: true, exports };
    }
    const { createDispensacion } = require('../src/services/dispensacion.service');
    let stage, file, event;
    const db = {
        release() {},
        async query(sql, args = []) {
            const rows = (...values) => ({ rows: values.filter(Boolean) });
            if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql)) return rows();
            if (sql.includes('session_version')) return rows({ id: args[0] });
            if (sql.includes('FROM ips_accesos')) return rows({ ips_id: 'ips-a', clinico: true });
            if (sql.includes('FROM farmacia_personal_dispensacion')) return rows({ farmacia_id: args[0] });
            if (sql.includes('SELECT DISTINCT s.id,s.fecha')) {
                assert.match(sql, /d.ips_id=\$1 AND d.farmacia_id=fa.farmacia_id/);
                return rows({ ...assigned, estado_autorizacion: stage?.estado },
                    { ...assigned, id: 11, paciente_id: 8, eps_id: 'eps-b' });
            }
            if (sql.includes('FROM farmacia_rutas_eps') || sql.includes('d.autorizacion_fecha,d.autorizacion_nombre')) return rows();
            if (sql.includes('FROM solicitudes WHERE id=$1 FOR UPDATE')) return rows({ id: args[0], usuario_id: 2, estado: 'PENDIENTE' });
            if (sql.includes('vencida FROM dispensaciones_etapas')) return rows(stage);
            if (sql.includes('FROM afiliado_cuentas_origen')) return rows({ eps_id: patient.eps_id, afiliado_id: patient.id });
            if (sql.includes('pg_advisory_xact_lock') || sql.includes('FROM ips_autorizaciones_afiliado') ||
                sql.includes('FROM farmacia_stock_eventos')) return rows();
            if (sql.includes('SELECT fa.farmacia_id')) return rows({ farmacia_id: 3 });
            if (sql.includes('FROM dispensacion_eventos')) {
                return rows(event?.key === args[1] && { resultado: event.result, coincide: event.input === args[4] });
            }
            if (sql.includes('INSERT INTO dispensaciones_etapas')) {
                assert.equal(stage, undefined);
                const [solicitud_id, ips_id, farmacia_id, vence_at, contenido, nombre] = args;
                stage = { solicitud_id, ips_id, farmacia_id, vence_at, estado: 'DOCUMENTADA', etapa_indice: 0,
                    autorizadas: {}, saldo: {}, saldo_etapa: {}, preparadas: {}, visita_activa: null };
                file = { contenido, nombre };
                return rows(stage);
            }
            if (sql.includes('INSERT INTO dispensacion_eventos')) {
                assert.equal(event, undefined);
                event = { key: args[1], input: args[4], result: JSON.parse(args[5]) };
                return rows();
            }
            if (sql.includes('SELECT autorizacion_pdf AS contenido')) return rows(file);
            assert.fail(sql);
        }
    };
    const service = createDispensacion({ connect: async () => db });
    const ips = { id: 4, rol_id: 4, sv: 1 };
    const search = await service.autorizacionesIps(ips, { buscar: patient.documento });
    assert.deepEqual(search.pacientes.map(a => a.id), [patient.id]);
    assert.deepEqual(search.opciones.map(o => o.id), [assigned.id]);

    const pdf = await PDFDocument.create();
    pdf.addPage();
    const content = Buffer.from(await pdf.save());
    const payload = { nombre: 'autorizacion.pdf', contenido: content.toString('base64'), vence_at: new Date(Date.now() + 600000).toISOString() };
    const send = (patientId, key) => service.procesar(ips, assigned.id, 'ENVIAR_AUTORIZACION', key, { ...payload, paciente_id: patientId });
    await assert.rejects(send(8, randomUUID()), { status: 409 });
    const key = randomUUID();
    const result = await send(2, key);
    assert.equal(result.solicitud_id, assigned.id);
    assert.equal(result.farmacia_id, 3);
    assert.equal(result.estado, 'DOCUMENTADA');
    assert.deepEqual(await send(2, key), result);
    await assert.rejects(send(2, randomUUID()), { status: 409 });
    const pharmacy = id => ({ id, rol_id: 3, sv: 1 });
    assert.deepEqual((await service.autorizacionPdf(pharmacy(3), assigned.id)).contenido, content);
    await assert.rejects(service.autorizacionPdf(pharmacy(6), assigned.id), { status: 403 });
    stage.estado = 'AUTORIZADA';
    const accepted = await service.autorizacionesIps(ips, { buscar: patient.documento });
    assert.equal(accepted.opciones[0].id, assigned.id);
    assert.equal(accepted.opciones[0].estado_autorizacion, 'AUTORIZADA');
    await assert.rejects(send(2, randomUUID()), { status: 409 });
});
