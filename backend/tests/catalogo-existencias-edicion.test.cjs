const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const test = require('node:test');

test('Editar medicamento recupera cantidad, stock y mínimo en un esquema anterior', async t => {
    const db = await PGlite.create();
    t.after(() => db.close());
    await db.exec(`
        CREATE TABLE usuarios(id int PRIMARY KEY, rol_id int, estado text);
        CREATE TABLE categorias(id int PRIMARY KEY, nombre text);
        CREATE TABLE medicamentos(id int PRIMARY KEY, nombre text, descripcion text, presentacion text,
            imagen text, categoria_id int, precio numeric, estado text, stock int, stock_minimo int, updated_at timestamp);
        CREATE TABLE farmacia_catalogo_autorizaciones(farmacia_id int, activa bool, puede_crear bool);
        CREATE TABLE farmacia_catalogo_ambitos(farmacia_id int, medicamento_id int, version int, activa bool);
        CREATE TABLE farmacia_catalogo_auditoria(farmacia_id int, medicamento_id int, accion text, campos text[]);
        INSERT INTO usuarios VALUES (3,3,'ACTIVO');
        INSERT INTO categorias VALUES (1,'General');
        INSERT INTO medicamentos VALUES (7,'Medicamento',NULL,'Caja',NULL,1,10,'DISPONIBLE',35,9,NULL);
        ALTER TABLE medicamentos ADD COLUMN codigo_fuente text, ADD COLUMN nombre_generico text,
            ADD COLUMN principio_activo text, ADD COLUMN concentracion text, ADD COLUMN forma_farmaceutica text,
            ADD COLUMN via_administracion text, ADD COLUMN registro_sanitario text, ADD COLUMN estado_registro_invima text,
            ADD COLUMN catalogo_verificado bool, ADD COLUMN cum text, ADD COLUMN ium text, ADD COLUMN titular_registro text,
            ADD COLUMN modalidad_comercializacion text, ADD COLUMN created_at timestamp, ADD COLUMN requiere_formula bool;
        INSERT INTO farmacia_catalogo_autorizaciones VALUES (3,true,true);
        INSERT INTO farmacia_catalogo_ambitos VALUES (3,7,1,true);
    `);
    await assert.rejects(db.query('SELECT stock, unidades_por_caja FROM medicamentos WHERE id=7'), {code:'42703'});
    const prisma = require.resolve('../src/config/prisma');
    require.cache[prisma] = {loaded:true,exports:{
        $queryRawUnsafe:async (sql,...params) => (await db.query(sql,params)).rows
    }};
    t.after(() => delete require.cache[prisma]);
    const controller = require('../src/controllers/farmacia-existencias.controller');
    const read = async () => {
        let body;
        await controller.detalleMedicamento({params:{id:'7'},query:{}},{
            json(value) { body = value; },
            status(code) { assert.equal(code,200); return this; }
        });
        const {unidades_por_caja,stock,stock_minimo,presentacion} = body.medicamento;
        return {unidades_por_caja,stock,stock_minimo,presentacion};
    };
    assert.deepEqual(await read(), {unidades_por_caja:null,stock:35,stock_minimo:9,presentacion:'Caja'});

    const connection = {query:db.query.bind(db),release(){}};
    const catalog = require('../src/repositories/farmacia-catalogo.repository').createCatalogoRepository({
        connect:async () => connection
    });
    const input = {nombre:'Medicamento',descripcion:null,presentacion:'Caja',categoria_id:1,estado:'DISPONIBLE'};
    await catalog.guardar(3,{...input,version:1,descripcion:'Editado'},7);
    assert.deepEqual(await read(), {unidades_por_caja:null,stock:35,stock_minimo:9,presentacion:'Caja'});
    await db.exec('ALTER TABLE medicamentos ADD COLUMN unidades_por_caja int; UPDATE medicamentos SET unidades_por_caja=12');
    assert.deepEqual(await read(), {unidades_por_caja:12,stock:35,stock_minimo:9,presentacion:'Caja'});
    await catalog.guardar(3,{...input,version:2,stock_minimo:5},7);
    assert.deepEqual(await read(), {unidades_por_caja:12,stock:35,stock_minimo:5,presentacion:'Caja'});
});
