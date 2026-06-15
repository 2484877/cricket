import api from './client';

export const authApi = {
  login: (body) => api.post('/auth/login', body).then((r) => r.data),
};

export const teamApi = {
  list:   ()         => api.get('/admin/teams').then((r) => r.data),
  create: (body)     => api.post('/admin/teams', body).then((r) => r.data),
  update: (id, body) => api.put(`/admin/teams/${id}`, body).then((r) => r.data),
  delete: (id)       => api.delete(`/admin/teams/${id}`).then((r) => r.data),
};

/* Global player catalog. A player exists independent of any team; they're
   added to a team's squad via squadApi.upsert. */
export const playerApi = {
  list:   (q)        => api.get('/admin/players', { params: q ? { q } : {} }).then((r) => r.data),
  create: (body)     => api.post('/admin/players', body).then((r) => r.data),
  update: (id, body) => api.put(`/admin/players/${id}`, body).then((r) => r.data),
  delete: (id)       => api.delete(`/admin/players/${id}`).then((r) => r.data),
};

export const squadApi = {
  get:    (teamId) => api.get(`/admin/squads/${teamId}`).then((r) => r.data),
  upsert: (body)   => api.post('/admin/squads', body).then((r) => r.data),
};

export const tournamentApi = {
  list:   ()     => api.get('/admin/tournaments').then((r) => r.data),
  create: (body) => api.post('/admin/tournaments', body).then((r) => r.data),
};

export const matchApi = {
  list:     (status) => api.get('/admin/matches', { params: status ? { status } : {} }).then((r) => r.data),
  get:      (id)     => api.get(`/admin/matches/${id}`).then((r) => r.data),
  create:   (body)   => api.post('/admin/matches', body).then((r) => r.data),
  update:   (id, body) => api.put(`/admin/matches/${id}`, body).then((r) => r.data),
  delete:   (id)     => api.delete(`/admin/matches/${id}`).then((r) => r.data),

  toss:       (id, body) => api.post(`/admin/matches/${id}/toss`, body).then((r) => r.data),
  playingXi:  (id, body) => api.post(`/admin/matches/${id}/playing-xi`, body).then((r) => r.data),
  start:      (id)       => api.post(`/admin/matches/${id}/start`).then((r) => r.data),

  setBowler:     (id, body) => api.post(`/admin/matches/${id}/bowler`, body).then((r) => r.data),
  changeBowler:  (id, body) => api.post(`/admin/matches/${id}/bowler/change`, body).then((r) => r.data),
  setBatter:     (id, body) => api.post(`/admin/matches/${id}/batter`, body).then((r) => r.data),
  switchBatter:  (id, body) => api.post(`/admin/matches/${id}/batter/switch`, body).then((r) => r.data),
  ball:          (id, body) => api.post(`/admin/matches/${id}/ball`, body).then((r) => r.data),
  undo:          (id)       => api.post(`/admin/matches/${id}/undo`).then((r) => r.data),
  setOvers:      (id, body) => api.post(`/admin/matches/${id}/overs`, body).then((r) => r.data),

  abandon:    (id, body) => api.post(`/admin/matches/${id}/abandon`, body).then((r) => r.data),
  endMatch:   (id, body) => api.post(`/admin/matches/${id}/end`, body).then((r) => r.data),
  startSuperOver: (id, body) => api.post(`/admin/matches/${id}/super-over`, body).then((r) => r.data),
  announce:   (id, body) => api.post(`/admin/matches/${id}/announcements`, body).then((r) => r.data),
  setTarget:  (id, body) => api.post(`/admin/matches/${id}/target`, body).then((r) => r.data),
};
