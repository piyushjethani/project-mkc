import { sendError, sendSuccess } from '../utils/response.js';
import {
  addHomepageSectionItem,
  createWeddingEditCardService,
  deleteWeddingEditCardService,
  getAdminHomepageManagementData,
  getPublicHomepageSections,
  removeHomepageSectionItem,
  reorderHomepageSectionItems,
  reorderWeddingEditCardsService,
  updateAdminHomepageSectionSetting,
  updateWeddingEditCardService,
} from '../services/homepage.service.js';

export const getHomepageSections = async (req, res, next) => {
  try {
    const sections = await getPublicHomepageSections();
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    return sendSuccess(res, {
      message: 'Homepage sections retrieved.',
      data: sections,
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminHomepageSections = async (req, res, next) => {
  try {
    const data = await getAdminHomepageManagementData();
    return sendSuccess(res, {
      message: 'Admin homepage management data retrieved.',
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const putAdminHomepageSectionSetting = async (req, res, next) => {
  try {
    const adminId = req.admin?.id ? String(req.admin.id) : null;
    const updated = await updateAdminHomepageSectionSetting(
      req.params.sectionKey,
      req.body || {},
      adminId
    );
    return sendSuccess(res, {
      message: 'Homepage section settings saved.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const postAdminHomepageSectionItem = async (req, res, next) => {
  try {
    const created = await addHomepageSectionItem(req.params.sectionKey, req.body || {});
    return sendSuccess(res, {
      message: 'Item added to homepage section.',
      statusCode: 201,
      data: created,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAdminHomepageSectionItem = async (req, res, next) => {
  try {
    await removeHomepageSectionItem(req.params.itemId);
    return sendSuccess(res, {
      message: 'Item removed from homepage section.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

export const putAdminHomepageSectionOrder = async (req, res, next) => {
  try {
    const { orderedIds } = req.body || {};
    if (!Array.isArray(orderedIds)) {
      return sendError(res, { message: 'orderedIds array is required.', statusCode: 400 });
    }
    await reorderHomepageSectionItems(req.params.sectionKey, orderedIds);
    return sendSuccess(res, { message: 'Section order updated.', data: null });
  } catch (error) {
    next(error);
  }
};

export const postAdminWeddingCard = async (req, res, next) => {
  try {
    const card = await createWeddingEditCardService(req.body || {});
    return sendSuccess(res, {
      message: 'Wedding Edit card created.',
      statusCode: 201,
      data: card,
    });
  } catch (error) {
    next(error);
  }
};

export const putAdminWeddingCard = async (req, res, next) => {
  try {
    const updated = await updateWeddingEditCardService(req.params.id, req.body || {});
    return sendSuccess(res, {
      message: 'Wedding Edit card updated.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAdminWeddingCard = async (req, res, next) => {
  try {
    await deleteWeddingEditCardService(req.params.id);
    return sendSuccess(res, {
      message: 'Wedding Edit card deleted.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

export const putAdminWeddingCardsOrder = async (req, res, next) => {
  try {
    const { orderedIds } = req.body || {};
    if (!Array.isArray(orderedIds)) {
      return sendError(res, { message: 'orderedIds array is required.', statusCode: 400 });
    }
    await reorderWeddingEditCardsService(orderedIds);
    return sendSuccess(res, { message: 'Wedding Edit cards reordered.', data: null });
  } catch (error) {
    next(error);
  }
};
