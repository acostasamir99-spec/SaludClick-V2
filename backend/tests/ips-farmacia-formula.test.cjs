const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const test = require('node:test');

test('la fórmula disponible se vincula al trámite aceptado sin modificar la autorización', async () => {
    const prismaDev = require.resolve('@prisma/dev', { paths: [require.resolve('prisma/package.json')] });
    const { PGlite } = createRequire(prismaDev)('@electric-sql/pglite');
    const db = await PGlite.create();
    const pendingFile = randomUUID() + '.pdf';
    const files = new Map();
    try {
        await db.exec(`
            CREATE TABLE usuarios(id int PRIMARY KEY, rol_id int, estado text);
            CREATE TABLE solicitudes(id int PRIMARY KEY, usuario_id int, fecha timestamptz, estado text,
                tipo_entrega text, direccion text, solo_formula bool, updated_at timestamptz);
            CREATE TABLE dispensaciones_etapas(solicitud_id int PRIMARY KEY, estado text, farmacia_id int,
                autorizacion_pdf bytea, autorizacion_actor_id int, vence_at timestamptz, visita_iniciada bool);
            CREATE TABLE farmacia_asignaciones(solicitud_id int, farmacia_id int, activa bool, version int);
            CREATE TABLE dispensacion_eventos(solicitud_id int, accion text);
            CREATE TABLE formulas_medicas(id serial PRIMARY KEY, usuario_id int, nombre_archivo text,
                nombre_original text, tipo_mime text, estado text);
            CREATE TABLE farmacia_formulas_autorizadas(solicitud_id int, formula_id int, autorizado_por int, activa bool);
            CREATE TABLE detalle_solicitud(solicitud_id int, subtotal numeric);
            CREATE TABLE pagos(id int PRIMARY KEY, solicitud_id int, estado text, metodo text, marca text, ultimos_digitos text);
            CREATE TABLE solicitudes_ocultas_paciente(usuario_id int, solicitud_id int);
            INSERT INTO usuarios VALUES (2,2,'ACTIVO'),(8,2,'ACTIVO');
            INSERT INTO solicitudes VALUES (25,2,now(),'PENDIENTE','RECOGER',NULL,true,now());
            INSERT INTO dispensaciones_etapas VALUES (25,'AUTORIZADA',3,decode('01','hex'),4,now()+interval '1 hour',false);
            INSERT INTO farmacia_asignaciones VALUES (25,3,true,1);
            INSERT INTO dispensacion_eventos VALUES (25,'ACEPTAR_AUTORIZACION');
        `);
        await db.query("INSERT INTO formulas_medicas VALUES (DEFAULT,2,$1,'anterior.pdf','application/pdf','APROBADA')", [pendingFile]);
        await db.exec('INSERT INTO farmacia_formulas_autorizadas VALUES (25,1,2,true)');
        for (const [name, exports] of [
            ['config/database', { connect: async () => ({ query: db.query.bind(db), release() {} }), query: db.query.bind(db) }],
            ['services/private-object-storage', {
                locate: async name => files.has(name) ? name : null,
                read: async name => files.get(name),
                write: async (name, content) => files.set(name, content),
                remove: async name => files.delete(name)
            }],
            ['repositories/farmacia-operacion.repository', { createRepository: () => ({
                verificarAsignacionEn: async (_, pharmacy, order) => assert.deepEqual([pharmacy, order], [3, 25]),
                autorizarFormulaEn: (connection, user, order, formula) =>
                    connection.query('INSERT INTO farmacia_formulas_autorizadas VALUES ($1,$2,$3,true)', [order, formula, user])
            }) }],
            ['repositories/formula.repository', { crear: async (file, connection) => {
                const { rows } = await connection.query(`INSERT INTO formulas_medicas
                    VALUES (DEFAULT,$1,$2,$3,$4,'APROBADA') RETURNING id`,
                [file.usuarioId, file.nombreArchivo, file.nombreOriginal, file.tipoMime]);
                return rows[0].id;
            } }]
        ]) {
            const filename = require.resolve('../src/' + name);
            require.cache[filename] = { filename, loaded: true, exports };
        }
        const orders = require('../src/repositories/order.repository');
        const attach = (patient, name = 'formula.pdf') =>
            orders.crearSolicitudFormula(patient, randomUUID(), 'hash', name, Buffer.from('formula'), 25);
        assert.equal((await orders.listarPedidosUsuario(2))[0].permite_adjuntar_formula, true);
        assert.deepEqual(await orders.listarPedidosUsuario(8), []);
        await assert.rejects(attach(8), { status: 409 });
        assert.equal((await attach(2)).solicitudId, 25);
        assert.equal((await attach(2)).replayed, true);
        await assert.rejects(attach(2, 'otra.pdf'), { status: 409 });
        assert.equal((await orders.listarPedidosUsuario(2))[0].permite_adjuntar_formula, false);
        assert.equal(files.size, 1);
        assert.deepEqual((await db.query('SELECT solicitud_id,estado,farmacia_id FROM dispensaciones_etapas')).rows,
            [{ solicitud_id: 25, estado: 'AUTORIZADA', farmacia_id: 3 }]);
        assert.deepEqual((await db.query('SELECT * FROM dispensacion_eventos')).rows,
            [{ solicitud_id: 25, accion: 'ACEPTAR_AUTORIZACION' }]);
        assert.deepEqual((await db.query('SELECT id FROM solicitudes')).rows, [{ id: 25 }]);
    } finally {
        await db.close();
    }
});
