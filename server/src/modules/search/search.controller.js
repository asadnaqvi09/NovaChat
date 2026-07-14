const asyncHandler = require('../../utils/asyncHandler');
const { success } = require('../../utils/ApiResponse');
const searchService = require('./search.service');

const search = asyncHandler(async (req, res) => {
  const data = await searchService.search(req.userId, {
    q: req.query.q,
    limit: req.query.limit,
  });
  return success(res, data);
});

module.exports = { search };
