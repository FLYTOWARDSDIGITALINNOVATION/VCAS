export const A6_RECEIPT_PRINT_STYLES = `
  @page {
    size: A6 portrait;
    margin: 0;
  }

  @media print {
    html,
    body {
      width: 100% !important;
      height: auto !important;
      min-height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
    }

    body {
      display: block !important;
      text-align: center !important;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .receipt-box {
      width: 95mm !important;
      max-width: 95mm !important;
      min-height: 0 !important;
      height: auto !important;
      display: block !important;
      margin: 5mm auto !important;
      padding: 3mm !important;
      border-radius: 2mm !important;
      page-break-inside: avoid;
      break-inside: avoid;
    }

    .receipt-box .meta-grid {
      gap: 1.5mm 2mm !important;
      margin-bottom: 2mm !important;
      padding: 2mm !important;
    }

    .receipt-box .meta-item {
      min-width: 0;
    }

    .receipt-box .meta-item strong {
      overflow-wrap: anywhere;
      word-break: break-word;
    }

    .receipt-box table {
      width: 100% !important;
      table-layout: fixed !important;
      margin-bottom: 2mm !important;
    }

    .receipt-box th,
    .receipt-box td {
      padding: 1mm 0.6mm !important;
      font-size: 7px !important;
      line-height: 1.15;
      overflow-wrap: anywhere;
    }

    .receipt-box tr {
      page-break-inside: avoid;
      break-inside: avoid;
    }

    .receipt-box .footer-sign {
      padding-top: 2mm !important;
      margin-top: 4mm !important;
    }

    .receipt-box .sign-box {
      min-width: 0 !important;
    }

    .receipt-box .sign-line {
      margin-top: 5mm !important;
    }

    .receipt-box .note {
      margin-top: 2mm !important;
    }
  }
`;
