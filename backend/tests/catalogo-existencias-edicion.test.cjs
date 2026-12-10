const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const test = require('node:test');

test('Editar medicamento recupera cantidad, stock y mínimo en un esquema anterior', async t => {
    const db = await PGlite.create();
    t.after(() => db.close());
    await db.exec(`
        CREATE TABLE usuarios(id int PRIMARY KEY, rol_id int, estado text);
        CREATE TABLE categorias(id int PRIMARY KEY);
        CREATE TABLE medicamentos(id int PRIMARY KEY, nombre text, descripcion text, presentacion text,
            imagen text, categoria_id int, precio numeric, estado text, stock int, stock_minimo int, updated_at timestamp);
        CREATE TABLE farmacia_catalogo_autorizaciones(farmacia_id int, activa bool, puede_crear bool);
        CREATE TABLE farmacia_catalogo_ambitos(farmacia_id int, medicamento_id int, version int, activa bool);
        CREATE TABLE farmacia_catalogo_auditoria(farmacia_id int, medicamento_id int, accion text, campos text[]);
        INSERT INTO usuarios VALUES (3,3,'ACTIVO');
        INSERT INTO categorias VALUES (1);
        INSERT INTO medicamentos VALUES (7,'Medicamento',NULL,'Caja',NULL,1,10,'DISPONIBLE',35,9,NULL);
        INSERT INTO farmacia_catalogo_autorizaciones VALUES (3,true,true);
        INSERT INTO farmacia_catalogo_ambitos VALUES (3,7,1,true);
    `);
    const read = async () => (await db.query(
        'SELECT unidades_por_caja,stock,stock_minimo FROM medicamentos WHERE id=7')).rows[0];
    await assert.rejects(read, {code:'42703'});
    const {ensureUnitsPerBox} = require('../src/config/farmacia-catalogo-schema');
    await ensureUnitsPerBox(db);
    assert.deepEqual(await read(), {unidades_por_caja:null,stock:35,stock_minimo:9});

    const connection = {query:db.query.bind(db),release(){}};
    const catalog = require('../src/repositories/farmacia-catalogo.repository').createCatalogoRepository({
        connect:async () => connection
    });
    const input = {nombre:'Medicamento',descripcion:null,presentacion:'Caja',categoria_id:1,estado:'DISPONIBLE'};
    const {medicamento} = await catalog.guardar(3,{...input,version:1,unidades_por_caja:12},7);
    assert.equal(medicamento.unidades_por_caja,12);
    await ensureUnitsPerBox(db);
    assert.deepEqual(await read(), {unidades_por_caja:12,stock:35,stock_minimo:9});
    await catalog.guardar(3,{...input,version:2,stock_minimo:5},7);
    assert.deepEqual(await read(), {unidades_por_caja:12,stock:35,stock_minimo:5});
});
