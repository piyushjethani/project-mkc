import api from './api';

export async function getPublicHomepageSectionsApi() {
  const res = await api.get('/homepage-sections');
  return res.data;
}

export async function getAdminHomepageSectionsApi() {
  const res = await api.get('/admin/homepage-sections');
  return res.data;
}

export async function updateAdminHomepageSectionSettingApi(sectionKey, payload) {
  return api.put(`/admin/homepage-sections/${encodeURIComponent(sectionKey)}/settings`, payload);
}

export async function addAdminHomepageSectionItemApi(sectionKey, payload) {
  return api.post(`/admin/homepage-sections/${encodeURIComponent(sectionKey)}/items`, payload);
}

export async function removeAdminHomepageSectionItemApi(itemId) {
  return api.delete(`/admin/homepage-sections/items/${encodeURIComponent(itemId)}`);
}

export async function reorderAdminHomepageSectionItemsApi(sectionKey, orderedIds) {
  return api.put(`/admin/homepage-sections/${encodeURIComponent(sectionKey)}/reorder`, {
    orderedIds,
  });
}

export async function createAdminWeddingCardApi(payload) {
  return api.post('/admin/homepage-sections/wedding-cards', payload);
}

export async function updateAdminWeddingCardApi(id, payload) {
  return api.put(`/admin/homepage-sections/wedding-cards/${encodeURIComponent(id)}`, payload);
}

export async function deleteAdminWeddingCardApi(id) {
  return api.delete(`/admin/homepage-sections/wedding-cards/${encodeURIComponent(id)}`);
}

export async function reorderAdminWeddingCardsApi(orderedIds) {
  return api.put('/admin/homepage-sections/wedding-cards/reorder', { orderedIds });
}
