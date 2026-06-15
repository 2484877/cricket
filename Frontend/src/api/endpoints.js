import api from './client';

/* ---------- Auth ---------- */
export const authApi = {
  signup: (body) => api.post('/auth/signup', body).then((r) => r.data),
  login:  (body) => api.post('/auth/login', body).then((r) => r.data),
  logout: ()     => api.post('/auth/logout').then((r) => r.data),
};

/* ---------- User ---------- */
export const userApi = {
  me:       ()  => api.get('/users/me').then((r) => r.data),
  deleteMe: ()  => api.delete('/users/me').then((r) => r.data),
};

/* ---------- Matches ---------- */
export const matchApi = {
  list: ()     => api.get('/matches').then((r) => r.data),
  get:  (id)   => api.get(`/matches/${id}`).then((r) => r.data),
};

/* ---------- Fantasy teams ---------- */
export const teamApi = {
  create:        (body)        => api.post('/teams', body).then((r) => r.data),
  update:        (id, body)    => api.put(`/teams/${id}`, body).then((r) => r.data),
  get:           (id)          => api.get(`/teams/${id}`).then((r) => r.data),
  listForMatch:  (matchId)     => api.get('/teams', { params: { matchId } }).then((r) => r.data),
};

/* ---------- Contests ---------- */
export const contestApi = {
  listForMatch: (matchId) => api.get('/contests', { params: { matchId } }).then((r) => r.data),
  get:          (id)      => api.get(`/contests/${id}`).then((r) => r.data),
  prizeBreakup: (id)      => api.get(`/contests/${id}/prize-breakup`).then((r) => r.data),
  issueAdToken: (id)      => api.post(`/contests/${id}/ad-token`).then((r) => r.data),
  join:         (body)    => api.post('/contests/join', body).then((r) => r.data),
  leaderboard:  (id, limit = 100) =>
    api.get(`/contests/${id}/leaderboard`, { params: { limit } }).then((r) => r.data),
  myEntries:    ()        => api.get('/contests/me').then((r) => r.data),
};

/* ---------- Scorecard ---------- */
export const scorecardApi = {
  get: (matchId) => api.get(`/scorecards/${matchId}`).then((r) => r.data),
};

/* ---------- Wallet ---------- */
export const walletApi = {
  get:          ()       => api.get('/wallet').then((r) => r.data),
  transactions: ()       => api.get('/wallet/transactions').then((r) => r.data),
  convert:      (coins)  => api.post('/wallet/convert', { gameCoins: coins }).then((r) => r.data),
};

/* ---------- Withdrawals ---------- */
export const withdrawalApi = {
  request: (body) => api.post('/withdrawals', body).then((r) => r.data),
  mine:    ()     => api.get('/withdrawals').then((r) => r.data),
};

/* ---------- Admin ---------- */
export const adminApi = {
  // Matches — admin now syncs from score API; no manual create.
  listMatches:  ()     => api.get('/admin/matches').then((r) => r.data),
  getMatch:     (id)   => api.get(`/admin/matches/${id}`).then((r) => r.data),
  syncMatches:  ()     => api.post('/admin/matches/sync').then((r) => r.data),

  // Contests
  createContest:    (body)     => api.post('/admin/contests', body).then((r) => r.data),
  updateContest:    (id, body) => api.put(`/admin/contests/${id}`, body).then((r) => r.data),
  announceContest:  (id, body) => api.post(`/admin/contests/${id}/announcements`, body).then((r) => r.data),
  distribute:       (id)       => api.post(`/admin/contests/${id}/distribute`).then((r) => r.data),

  // Users
  listUsers:    ()         => api.get('/admin/users').then((r) => r.data),
  changeStatus: (id, body) => api.post(`/admin/users/${id}/status`, body).then((r) => r.data),
  grantAdmin:   (id)       => api.post(`/admin/users/${id}/grant-admin`).then((r) => r.data),

  // Withdrawals
  pendingWithdrawals: () => api.get('/admin/withdrawals/pending').then((r) => r.data),
  review: (id, body)     => api.post(`/admin/withdrawals/${id}/review`, body).then((r) => r.data),
};
