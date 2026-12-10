const verificarAcceso = (req, res) => {
    res.json({
        ok: true,
        mensaje: "Acceso autorizado al panel IPS."
    });
};

module.exports = { verificarAcceso };
