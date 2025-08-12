// Quiz Management API endpoints

const { prisma } = require('../config/database');
const { generateId } = require('../utils/generators');

class QuizController {
  static async create(req, res) {
    try {
      console.log(req);
      const { title, description, categories, questions } = req.body;
      const id = generateId();
      
      const quiz = await prisma.quiz.create({
        data: {
          id,
          title,
          description: description || '',
          categories: JSON.stringify(categories || []),
          questions: JSON.stringify(questions || []),
        }
      });
      
      res.json({
        ...quiz,
        categories: JSON.parse(quiz.categories),
        questions: JSON.parse(quiz.questions),
        status: 'draft'
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  static async getAll(req, res) {
    try {
      const quizzes = await prisma.quiz.findMany({
        orderBy: { createdAt: 'desc' }
      });
      
      res.json(quizzes.map(quiz => ({
        ...quiz,
        categories: JSON.parse(quiz.categories),
        questions: JSON.parse(quiz.questions)
      })));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  static async getById(req, res) {
    try {
      const quiz = await prisma.quiz.findUnique({
        where: { id: req.params.id }
      });
      
      if (!quiz) {
        return res.status(404).json({ error: 'Quiz not found' });
      }
      
      res.json({
        ...quiz,
        categories: JSON.parse(quiz.categories),
        questions: JSON.parse(quiz.questions)
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  static async update(req, res) {
    try {
      const { title, description, categories, questions, status } = req.body;
      
      const quiz = await prisma.quiz.update({
        where: { id: req.params.id },
        data: {
          title,
          description: description || '',
          categories: JSON.stringify(categories || []),
          questions: JSON.stringify(questions || []),
          status: status || 'draft'
        }
      });
      
      res.json({ message: 'Quiz updated successfully' });
    } catch (error) {
      if (error.code === 'P2025') {
        return res.status(404).json({ error: 'Quiz not found' });
      }
      res.status(500).json({ error: error.message });
    }
  }

  static async delete(req, res) {
    try {
      await prisma.quiz.delete({
        where: { id: req.params.id }
      });
      
      res.json({ message: 'Quiz deleted successfully' });
    } catch (error) {
      if (error.code === 'P2025') {
        return res.status(404).json({ error: 'Quiz not found' });
      }
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = QuizController;