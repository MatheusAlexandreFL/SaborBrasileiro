/**
 * Restringe a rota a determinados perfis (tipoUsuario presente no JWT).
 * Deve ser usado depois do middleware `auth`.
 *
 * @param {...string} perfis ex.: 'admin', 'dono'
 */
function autorizarPerfis(...perfis) {
    const permitidos = perfis.map((p) => p.toLowerCase());
    return (req, res, next) => {
        const tipo = req.usuario?.tipoUsuario?.toLowerCase();
        if (!tipo || !permitidos.includes(tipo)) {
            return res.status(403).json({ error: 'Você não tem permissão para acessar este recurso.' });
        }
        next();
    };
}

export default autorizarPerfis;
