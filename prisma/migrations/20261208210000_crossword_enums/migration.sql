-- LMS-135: kruiswoordraadsel. Nieuwe waarden staan in een eigen migratie, omdat PostgreSQL ze pas na commit in checks toelaat.
ALTER TYPE "QuizKind" ADD VALUE 'CROSSWORD';
ALTER TYPE "QuizQuestionType" ADD VALUE 'WORD';
