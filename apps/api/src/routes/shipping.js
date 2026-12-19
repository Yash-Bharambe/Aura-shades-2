import { Router } from 'express';
import { checkServiceability } from '../services/shiprocket.js';

const router = Router();

router.get('/serviceability', async (req, res) => {
  const pincode = String(req.query.pincode || '').trim();
  const result = await checkServiceability(pincode);
  if (!result.valid) {
    return res.status(400).json({ valid: false, error: 'Enter a valid 6-digit pincode' });
  }
  return res.json(result);
});

export default router;
