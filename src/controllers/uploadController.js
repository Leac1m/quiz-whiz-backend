// File upload endpoints

class UploadController {
  static async uploadMedia(req, res) {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }
      
      res.json({ 
        mediaUrl: `/uploads/${req.file.filename}`,
        originalName: req.file.originalname
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = UploadController;