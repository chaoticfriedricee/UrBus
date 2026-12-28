const resolveToken = (req) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  return scheme === 'Bearer' && token ? token : null;
};

export const fetchGroupAccess = async (token) => {
  const passengerServiceUrl = process.env.PASSENGER_SERVICE_URL || 'http://localhost:3011/urbus/v1';
  const response = await fetch(`${passengerServiceUrl}/groups/access`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(5000),
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error(`passenger-service respondió ${response.status}`);
  const payload = await response.json();
  return payload?.data ?? null;
};

export const ensureAuthenticated = (req, res, next) => {
  const token = resolveToken(req);
  if (!token) return res.status(401).json({ success: false, message: 'Token requerido.' });

  const getAccess = req.app.locals.getGroupAccess ?? fetchGroupAccess;
  Promise.resolve(getAccess(token)).then((access) => {
    if (!access?.userId || !access?.role) {
      return res.status(401).json({ success: false, message: 'Token inválido o sin acceso.' });
    }
    req.groupAccess = access;
    req.user = { id: access.userId, role: access.role };
    return next();
  }).catch((error) => res.status(502).json({
    success: false,
    message: 'No se pudo verificar el acceso con passenger-service.',
    error: error.message,
  }));
};

export const authorizeGroupItinerary = (req, res, next) => {
  const groupId = String(req.params.groupId || '').trim();
  if (!groupId) return res.status(400).json({ success: false, message: 'groupId requerido.' });

  const access = req.groupAccess;
  const ownsGroup = req.user.role === 'DRIVER_ROLE'
    && Array.isArray(access?.ownedGroupIds)
    && access.ownedGroupIds.includes(groupId);
  const isMember = ['USER_ROLE', 'PASSENGER_ROLE'].includes(req.user.role)
    && access?.memberGroupId === groupId;

  if (req.method !== 'GET' && !ownsGroup) {
    return res.status(403).json({ success: false, message: 'Solo el conductor asignado puede modificar el recorrido.' });
  }
  if (ownsGroup || (req.method === 'GET' && isMember)) return next();
  return res.status(403).json({ success: false, message: 'No tienes acceso al recorrido de este grupo.' });
};
