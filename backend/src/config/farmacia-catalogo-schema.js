async function ensureUnitsPerBox(db) {
    const { rows: [schema] } = await db.query(`
        SELECT EXISTS (
            SELECT 1 FROM pg_attribute
            WHERE attrelid='medicamentos'::regclass AND attname='unidades_por_caja' AND NOT attisdropped
        ) AS ready
    `);
    if (!schema.ready) {
        await db.query(`
            ALTER TABLE medicamentos ADD COLUMN IF NOT EXISTS unidades_por_caja integer
            CONSTRAINT medicamentos_unidades_por_caja_positivo CHECK (unidades_por_caja > 0)
        `);
    }
}

module.exports = { ensureUnitsPerBox };
