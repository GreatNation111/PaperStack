const fs = require('fs');
let code = fs.readFileSync('src/app/components/admin/CoursePapersManager.tsx', 'utf8');

// Normalize line endings to LF for consistent replacement
code = code.replace(/\r\n/g, '\n');

const target = '      </div>\n    </div>\n  );\n}';
const replacement = `      </div>
      <DocumentScannerModal
        courseCode={courseCode}
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onComplete={(scannedPdf, pageCount) => {
          setSelectedFile(scannedPdf);
          setSelectedFilePageCount(pageCount);
          setFormError('');
        }}
      />
    </div>
  );
}`;

if (code.includes(target)) {
  code = code.replace(target, replacement);
  fs.writeFileSync('src/app/components/admin/CoursePapersManager.tsx', code, 'utf8');
  console.log('Successfully mounted DocumentScannerModal');
} else {
  console.error('Target not found in CoursePapersManager.tsx');
}
