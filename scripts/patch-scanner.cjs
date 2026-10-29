const fs = require('fs');
let code = fs.readFileSync('src/app/components/admin/CoursePapersManager.tsx', 'utf8');

// 1. Add import
code = code.replace(
  "import { NativeDocumentEditor } from './NativeDocumentEditor';",
  "import { NativeDocumentEditor } from './NativeDocumentEditor';\nimport { DocumentScannerModal } from './DocumentScannerModal';"
);

// 2. Add state
code = code.replace(
  "const [uploadMode, setUploadMode] = useState<'pdf' | 'richtext'>('pdf');",
  "const [uploadMode, setUploadMode] = useState<'pdf' | 'richtext'>('pdf');\n  const [isScannerOpen, setIsScannerOpen] = useState(false);"
);

// 3. Replace scan label with scanner button and quick camera
code = code.replace(
  /Scan pages to PDF[\s\S]*?<\/label>\s*<\/div>/,
  `Scan pages to PDF
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            capture="environment"
                            onChange={(e) => void handleScannedImagesChange(e.target.files || null)}
                            className="sr-only"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setIsScannerOpen(true)}
                          className="inline-flex items-center justify-center h-10 px-4 rounded-lg bg-[#4F46E5]/15 border border-[#4F46E5]/40 text-sm font-semibold text-[#818CF8] hover:bg-[#4F46E5]/25 hover:text-white transition-colors"
                        >
                          Launch Document Scanner
                        </button>
                      </div>`
);

// 4. Mount modal
code = code.replace(
  '      </div>\n    </div>\n  );\n}',
  `      </div>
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
}`
);

fs.writeFileSync('src/app/components/admin/CoursePapersManager.tsx', code, 'utf8');
console.log('Script updated CoursePapersManager successfully');
