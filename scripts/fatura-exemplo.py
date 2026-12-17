# Gera a fatura de exemplo dos testes (PDF com código QR da AT e a mesma fatura como fotografia PNG).
# Uso: python3 scripts/fatura-exemplo.py   (precisa de reportlab e do pdftoppm)
import subprocess, os
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.graphics.barcode import qr
from reportlab.graphics.shapes import Drawing
from reportlab.graphics import renderPDF

raiz = os.path.join(os.path.dirname(__file__), '..', 'tests', 'fixtures')
pdf = os.path.join(raiz, 'fatura-exemplo.pdf')
QR = 'A:501964843*B:999999990*C:PT*D:FT*E:N*F:20261205*G:FT A2026/77*H:ABCD1234-77*I1:PT*I3:105.00*I4:6.30*I7:166.60*I8:38.32*N:44.62*O:316.22*Q:xY1z*R:9999'
c = canvas.Canvas(pdf, pagesize=A4)
W, H = A4
c.setFont('Helvetica-Bold', 15); c.drawString(40, H - 50, 'AGRO EXEMPLO, LDA')
c.setFont('Helvetica', 9)
c.drawString(40, H - 64, 'Rua do Campo, 12  4730-123 Vila Verde')
c.drawString(40, H - 76, 'NIF: 501964843    Tel: 253 123 456')
c.setFont('Helvetica-Bold', 12); c.drawString(360, H - 50, 'FATURA FT A2026/77')
c.setFont('Helvetica', 9)
c.drawString(360, H - 64, 'Data: 05-12-2026'); c.drawString(360, H - 76, 'Vencimento: 04-01-2027'); c.drawString(360, H - 88, 'ATCUD: ABCD1234-77')
c.drawString(40, H - 110, 'Exmo. Sr. Cliente de exemplo'); c.drawString(40, H - 122, 'Contribuinte n.º 999999990')
y = H - 160
cols = [40, 90, 290, 340, 375, 440, 480, 520]
cab = ['Artigo', 'Descrição', 'Qtd.', 'Un.', 'Preço Unit.', 'Desc.', 'IVA', 'Total']
c.setFont('Helvetica-Bold', 9)
for x, t in zip(cols, cab): c.drawString(x, y, t)
c.line(40, y - 4, 555, y - 4)
c.setFont('Helvetica', 9)
linhas = [
  ['COB50', 'Cobre 50 - saco 25 kg', '2', 'SC', '52,50', '0,00', '6%', '105,00'],
  ['INS01', 'Inseticida X 1 L', '3', 'UN', '58,00', '10,00', '23%', '156,60'],
  ['PORT', 'Portes de envio', '1', 'UN', '10,00', '0,00', '23%', '10,00'],
]
for l in linhas:
  y -= 16
  for x, t in zip(cols, l): c.drawString(x, y, t)
  if l[0] == 'COB50':
    y -= 12; c.setFont('Helvetica', 8); c.drawString(90, y, 'Lote: CB2611   Val: 12/2029'); c.setFont('Helvetica', 9)
y -= 30
for t, v in [('Total Ilíquido', '271,60'), ('Total IVA', '44,62'), ('Total a pagar', '316,22 €')]:
  c.drawString(380, y, t); c.drawRightString(555, y, v); y -= 14
w = qr.QrCodeWidget(QR); b = w.getBounds(); s = 120.0 / (b[2] - b[0])
d = Drawing(120, 120, transform=[s, 0, 0, s, 0, 0]); d.add(w); renderPDF.draw(d, c, 40, 60)
c.drawString(170, 120, 'ABCD-Processado por programa certificado n.º 9999/AT')
c.save()
subprocess.run(['pdftoppm', '-r', '130', '-png', '-singlefile', pdf, os.path.join(raiz, 'fatura-exemplo')], check=True)
print('ok', pdf)
