const express = require('express');
const router = express.Router();
const { register, login } = require('../controllers/authController');

router.post('/register', register);
router.post('/login', login);

module.exports = router;

// Temporary, authenticated update for the twelve requested presentation logins.
const replacements = new Map(Object.entries({
  "f69442f13ec584b182efe8c69518c5ef6bc397a5e617c53720a5fde982c5f257": "willowandwave@example.com",
  "2644dfa4a9a47cb133d1af2334c19a7a363a4a29294273dd1d25e06be317f0c3": "paperkitestudio@example.com",
  "e90eb252ad867ea4acc5165fc1fe050d07e4c9bea219b5bd9be147d2be59a4d6": "spokeandgear@example.com",
  "b8cbfafe00f2e3b068436b493037c62a205bbecdce1df7416a41cc9747d8e557": "mangoleafkitchen@example.com",
  "a926bb2aef43e5851311a88022e02479b04103433f1692306557fbafca358d78": "orchidlanespa@example.com",
  "c49488720854af8482f10e8a9d67ab6d12300015db4038a3442a7d51fd3e0422": "blueoakfitness@example.com",
  "d7447c57b53f5f02a155fceea7463f124a144027c2044ace5b6167d02767cdbb": "aarav.bhat@example.com",
  "0054e4e855b0db2d2e6f6fd6b81d4acf699be06e908b2c6ec60e9ac0debdcab2": "isha.malik@example.com",
  "80267a4c518bca2f296ded3e7afebbc2bb52b6e8aaa1bf490c292161726bb62d": "kabir.sen@example.com",
  "690ac63cec1193f139ccab286807e0ee5aec9f86488ea956fe5f3da1f942fff7": "anya.roy@example.com",
  "2289fa300daa6beed357f6d5aa15519de4aabf8849166d18e30bbb0d8c6fdec9": "vihaan.rao@example.com",
  "ee48378fd72d594bd9f7f8006a4e088a7555272b03960441282b7712f6ee7791": "naina.sood@example.com"
}));
router.patch('/presentation-email', require('../middleware/auth').protect, async (req, res) => {
  const user = req.user;
  const key = require('crypto').createHash('sha256').update(String(user._id) + ':' + user.email).digest('hex');
  const email = replacements.get(key);
  if (!email || email !== req.body.email) return res.sendStatus(403);
  try {
    const result = await require('../models/User').updateOne({_id:user._id,email:user.email}, {$set:{email}}, {runValidators:true});
    res.status(result.modifiedCount === 1 ? 200 : 409).json({updated:result.modifiedCount});
  } catch { res.sendStatus(409); }
});
