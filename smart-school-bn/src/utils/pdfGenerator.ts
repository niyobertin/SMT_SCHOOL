import PDFDocument from 'pdfkit';
import { Response } from 'express';
import path from 'path';
import fs from 'fs';

export const generateOpenEndedPDF = (
    responses: any[],
    examTitle: string,
    res: Response
) => {
    const doc = new PDFDocument({ margin: 50 });

    const filename = `${examTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_responses.pdf`;
    res.setHeader('Content-disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-type', 'application/pdf');

    doc.pipe(res);

    // Title
    doc.fontSize(20).text('Exam Responses Export', { align: 'center' });
    doc.fontSize(14).text(examTitle, { align: 'center' });
    doc.moveDown();
    doc.fontSize(10).text(`Generated on: ${new Date().toLocaleString()}`, { align: 'center' });
    doc.moveDown(2);

    // Group by Question or Candidate? Let's do by Question for easier marking review
    // But the request implies per-candidate export? "Open-ended responses". 
    // Usually markers want to see all answers for Q1, then Q2. 
    // Let's stick to the list order passed in.

    responses.forEach((response, index) => {
        // Candidate Header
        doc.rect(50, doc.y, 500, 25).fill('#f0f0f0').stroke();
        doc.fillColor('#000000').fontSize(12).text(
            `${response.candidate.firstName} ${response.candidate.lastName} (${response.candidate.candidateId || 'N/A'})`,
            60,
            doc.y - 18
        );
        doc.moveDown(1.5);

        // Question
        doc.fontSize(11).font('Helvetica-Bold').text('Question:', { continued: true });
        doc.font('Helvetica').text(` ${response.question.question} (${response.question.points} pts)`);

        doc.moveDown(0.5);

        // Answer
        doc.font('Helvetica-Bold').text('Answer:');
        doc.font('Helvetica').fontSize(10).text(response.answerText || 'No answer provided.');

        doc.moveDown(0.5);

        // Score/Feedback if marked
        if (response.manualScore !== null && response.manualScore !== undefined) {
            doc.font('Helvetica-Bold').text('Score: ', { continued: true });
            doc.font('Helvetica').text(`${response.manualScore}/${response.question.points}`);

            if (response.feedback) {
                doc.font('Helvetica-Bold').text('Feedback: ', { continued: true });
                doc.font('Helvetica').text(response.feedback);
            }
        } else {
            doc.fontSize(9).text('Status: Pending Marking', { oblique: true });
        }

        doc.moveDown(2);

        // Add page break if needed, though pdfkit handles auto-flow well.
        // We can force a new page for every candidate if desired, but continuous is better for printing.
    });

    doc.end();
};

export const generateDetailedResultsPDF = (
    attempts: any[],
    examTitle: string,
    res: Response
) => {
    const doc = new PDFDocument({ margin: 50 });

    const filename = `${examTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_detailed_results.pdf`;
    res.setHeader('Content-disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-type', 'application/pdf');

    doc.pipe(res);

    // Title
    doc.fontSize(22).font('Helvetica-Bold').text('Detailed Examination Report', { align: 'center' });
    doc.fontSize(16).font('Helvetica').text(examTitle, { align: 'center' });
    doc.moveDown();
    doc.fontSize(10).text(`Generated on: ${new Date().toLocaleString()}`, { align: 'center' });
    doc.moveDown(2);

    attempts.forEach((attempt, aIndex) => {
        // Candidate Section Header (No background)
        doc.fillColor('#000000').fontSize(14).font('Helvetica-Bold').text(
            `Candidate: ${attempt.candidate.firstName} ${attempt.candidate.lastName} (${attempt.candidate.candidateId || 'N/A'})`,
            50,
            doc.y
        );
        doc.moveDown(1.5);

        // Attempt Summary
        doc.fontSize(12).font('Helvetica-Bold').text('Attempt Summary:');
        doc.fontSize(10).font('Helvetica');
        doc.text(`Score: ${attempt.score?.toFixed(2)}% (${attempt.isPassed ? 'PASSED' : 'FAILED'})`);
        doc.text(`Total Questions: ${attempt.totalQuestions}`);
        doc.text(`Completed at: ${attempt.endTime ? new Date(attempt.endTime).toLocaleString() : 'N/A'}`);
        doc.moveDown();

        // Answers
        doc.fontSize(12).font('Helvetica-Bold').text('Detailed Answers:');
        doc.moveDown(0.5);

        attempt.answers.forEach((answer: any, qIndex: number) => {
            const questionText = answer.examQuestion?.question || 'Unknown Question';
            const points = answer.points || 0;
            const maxPoints = answer.examQuestion?.points || 0;

            doc.fontSize(11).font('Helvetica-Bold').text(`${qIndex + 1}. ${questionText}`);
            doc.fontSize(10).font('Helvetica');

            // Display User Answer
            if (answer.examQuestion?.type === 'MULTIPLE_CHOICE' || answer.examQuestion?.type === 'TRUE_FALSE') {
                doc.text('Answer: ', { continued: true }).font('Helvetica-Bold').text(answer.userAnswer?.join(', ') || 'N/A');
            } else {
                doc.text('Answer: ').font('Helvetica').text(answer.answerText || 'N/A', { indent: 15 });
            }

            doc.font('Helvetica').text(`Marks: ${points}/${maxPoints}`, { align: 'right' });

            if (answer.feedback) {
                doc.font('Helvetica-Oblique').text(`Examiner Feedback: ${answer.feedback}`, { indent: 15 });
            }

            doc.moveDown();

            // Page break check (rough estimation)
            if (doc.y > 700) {
                doc.addPage();
            }
        });

        if (aIndex < attempts.length - 1) {
            doc.addPage();
        }
    });

    doc.end();
};

export interface CertificatePDFOptions {
  fullName: string;
  courseName: string;
  completionDate: string;
  certificateNumber: string;
  score: number;
  passingScore: number;
  certTitle?: string;
  issuingOrg?: string;
  description?: string;
  signatureName?: string;
  logoBuffer?: Buffer;
  qrBuffer?: Buffer;
  accentColor?: string;
}

export const generateCertificatePDF = (options: CertificatePDFOptions): Promise<Buffer> => {
  const {
    fullName,
    courseName,
    completionDate,
    certificateNumber,
    score,
    passingScore,
    certTitle = 'CERTIFICATE OF COMPLETION',
    issuingOrg = 'JobExam Rwanda',
    description,
    signatureName,
    logoBuffer,
    qrBuffer,
    accentColor = '#1a7ea5',
  } = options;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      layout: 'landscape',
      size: 'A4',
      margins: { top: 40, bottom: 40, left: 40, right: 40 },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;

    // Outer border
    doc.rect(20, 20, pageWidth - 40, pageHeight - 40).lineWidth(3).strokeColor(accentColor).stroke();
    doc.rect(25, 25, pageWidth - 50, pageHeight - 50).lineWidth(1).strokeColor('#6cb9cc').stroke();

    if (logoBuffer) {
      try {
        doc.image(logoBuffer, 45, 30, { fit: [50, 50] });
      } catch (err) {
        // A corrupt/unsupported logo image must never abort certificate generation.
      }
    }

    // Header bar
    doc.rect(40, 50, pageWidth - 80, 60).fill(accentColor);
    doc.fillColor('#ffffff').fontSize(22).font('Helvetica-Bold')
      .text(certTitle, 0, 65, { align: 'center', width: pageWidth });

    const contentLeft = 70;
    const contentWidth = pageWidth - 140;
    let yPos = 150;

    doc.fillColor(accentColor).fontSize(12).font('Helvetica')
      .text('This certifies that', contentLeft, yPos, { align: 'center', width: contentWidth });
    yPos += 30;

    doc.fillColor(accentColor).fontSize(28).font('Helvetica-Bold')
      .text(fullName, contentLeft, yPos, { align: 'center', width: contentWidth });
    yPos += 40;

    doc.fillColor('#333333').fontSize(12).font('Helvetica')
      .text('has successfully completed the', contentLeft, yPos, { align: 'center', width: contentWidth });
    yPos += 22;

    doc.fillColor(accentColor).fontSize(18).font('Helvetica-Bold')
      .text(courseName, contentLeft, yPos, { align: 'center', width: contentWidth });
    yPos += 35;

    if (description) {
      doc.fillColor('#555555').fontSize(11).font('Helvetica-Oblique')
        .text(description, contentLeft, yPos, { align: 'center', width: contentWidth });
      yPos = doc.y + 16;
    }

    doc.fillColor('#333333').fontSize(11).font('Helvetica')
      .text(`Date of Completion: ${completionDate}`, contentLeft, yPos, { align: 'center', width: contentWidth });
    yPos += 20;

    doc.fillColor('#333333').fontSize(11).font('Helvetica')
      .text(`Score: ${score.toFixed(1)}% (Passing: ${passingScore}%)`, contentLeft, yPos, { align: 'center', width: contentWidth });
    yPos += 35;

    // Divider
    doc.moveTo(pageWidth * 0.25, yPos).lineTo(pageWidth * 0.75, yPos).strokeColor('#cccccc').stroke();
    yPos += 25;

    doc.fillColor('#666666').fontSize(9).font('Helvetica')
      .text(`Verification ID: ${certificateNumber}`, contentLeft, yPos, { align: 'center', width: contentWidth });
    yPos += 16;

    doc.fillColor('#999999').fontSize(8).font('Helvetica')
      .text(`Verify at: https://jobexam.rw/certificates/verify/${certificateNumber}`, contentLeft, yPos, { align: 'center', width: contentWidth });

    if (qrBuffer) {
      try {
        doc.image(qrBuffer, 48, pageHeight - 130, { width: 72, height: 72 });
      } catch {
        // A failed QR image must not block the certificate PDF.
      }
    }

    if (signatureName) {
      doc.moveTo(pageWidth - 260, pageHeight - 90).lineTo(pageWidth - 100, pageHeight - 90).strokeColor('#999999').stroke();
      doc.fillColor('#333333').fontSize(10).font('Helvetica-Bold')
        .text(signatureName, pageWidth - 260, pageHeight - 84, { align: 'center', width: 160 });
      doc.fillColor('#999999').fontSize(8).font('Helvetica')
        .text('Authorized Signature', pageWidth - 260, pageHeight - 70, { align: 'center', width: 160 });
    }

    // Footer
    doc.fillColor('#999999').fontSize(8).font('Helvetica')
      .text(`© ${issuingOrg} | Official Certificate`, contentLeft, pageHeight - 55, { align: 'center', width: contentWidth });

    doc.end();
  });
};
