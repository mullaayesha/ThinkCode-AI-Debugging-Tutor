import { useEffect, useRef } from 'react';
import Editor, { loader, type OnMount } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';

loader.config({ monaco });

interface MonacoCodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  language: string;
  suspectedLine?: number;
  height?: string;
  readOnly?: boolean;
}

function getMonacoLanguageConfig(language: string): { monacoId: string; filename: string } {
  const norm = language.trim().toLowerCase();
  if (norm === 'java') return { monacoId: 'java', filename: 'Main.java' };
  if (norm === 'c') return { monacoId: 'c', filename: 'main.c' };
  if (norm === 'c++' || norm === 'cpp') return { monacoId: 'cpp', filename: 'main.cpp' };
  if (norm === 'javascript' || norm === 'js') return { monacoId: 'javascript', filename: 'main.js' };
  return { monacoId: 'python', filename: 'main.py' };
}

export default function MonacoCodeEditor({
  value,
  onChange,
  language,
  suspectedLine,
  height = '400px',
  readOnly = false,
}: MonacoCodeEditorProps) {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const decorationsRef = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);

  const { monacoId, filename } = getMonacoLanguageConfig(language);

  const applyLineDecoration = (line?: number) => {
    const editor = editorRef.current;
    const collection = decorationsRef.current;
    if (!editor || !collection) return;
    if (!line || line < 1) {
      collection.set([]);
      return;
    }
    const model = editor.getModel();
    const maxLine = model ? model.getLineCount() : line;
    const safeLine = Math.min(line, maxLine);
    collection.set([
      {
        range: new monaco.Range(safeLine, 1, safeLine, 1),
        options: {
          isWholeLine: true,
          className: 'bg-amber-500/15',
          linesDecorationsClassName: 'border-r-2 border-amber-500',
          hoverMessage: { value: 'Suspected area identified by ThinkCode Tutor' },
        },
      },
    ]);
  };

  const handleMount: OnMount = (editor) => {
    editorRef.current = editor;
    decorationsRef.current = editor.createDecorationsCollection([]);
    applyLineDecoration(suspectedLine);
  };

  useEffect(() => {
    applyLineDecoration(suspectedLine);
  }, [suspectedLine]);

  return (
    <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-950" data-testid="monaco-editor-container">
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900 border-b border-slate-800 text-xs text-slate-300">
        <span className="font-mono">{filename}</span>
        <span className="text-slate-400">
          {suspectedLine ? `Inspect near line ${suspectedLine}` : `${language} · Interactive Editor`}
        </span>
      </div>
      <Editor
        height={height}
        language={monacoId}
        theme="vs-dark"
        value={value}
        onChange={(val) => onChange(val ?? '')}
        onMount={handleMount}
        options={{
          minimap: { enabled: false },
          fontSize: 14,
          fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
          lineNumbers: 'on',
          scrollBeyondLastLine: false,
          automaticLayout: true,
          wordWrap: 'on',
          tabSize: 4,
          readOnly,
          padding: { top: 12, bottom: 12 },
          renderLineHighlight: 'all',
          scrollbar: {
            verticalScrollbarSize: 10,
            horizontalScrollbarSize: 10,
          },
        }}
        loading={
          <div className="p-4 text-xs font-mono text-slate-400 bg-slate-950" style={{ height }}>
            Loading Monaco Editor...
          </div>
        }
      />
    </div>
  );
}
