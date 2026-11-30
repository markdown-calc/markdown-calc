;;; test.el --- Emacs (eglot) end-to-end test for markdown-calc-language-server -*- lexical-binding: t -*-
;; Run: MARKDOWN_CALC_SERVER=/path/dist/server.js MARKDOWN_CALC_FIXTURE=fixture.md emacs --batch -l test.el
;; Exits with status 0 when every check passes.

(require 'eglot)
(require 'flymake)
(require 'project)

(defvar markdown-calc-test-failures 0)

(defun markdown-calc-test-check (name ok &optional detail)
  (if ok
      (princ (format "  ok   %s\n" name))
    (setq markdown-calc-test-failures (1+ markdown-calc-test-failures))
    (princ (format "  FAIL %s%s\n" name (if detail (format ": %s" detail) "")))))

(defun markdown-calc-test-wait (seconds predicate)
  "Wait up to SECONDS for PREDICATE, processing server output."
  (let ((deadline (+ (float-time) seconds)))
    (while (and (not (funcall predicate)) (< (float-time) deadline))
      (accept-process-output nil 0.1))
    (funcall predicate)))

;; Emacs 30 disables Flymake backends (and so Eglot's diagnostics) in files it does not trust;
;; the test file is a copy of our own fixture in a temporary directory.
(when (boundp 'trusted-content)
  (setq trusted-content :all))

;; Record that the server published diagnostics, independently of how Flymake shows them.
(defvar markdown-calc-test-published nil)
(advice-add 'eglot-handle-notification :before
            (lambda (_server method &rest params)
              (when (and (eq method 'textDocument/publishDiagnostics) (plist-get params :diagnostics))
                (setq markdown-calc-test-published t))))

(let* ((server (expand-file-name (or (getenv "MARKDOWN_CALC_SERVER") (error "MARKDOWN_CALC_SERVER is not set"))))
       (fixture (expand-file-name (or (getenv "MARKDOWN_CALC_FIXTURE") (error "MARKDOWN_CALC_FIXTURE is not set"))))
       ;; A directory name with a trailing slash: Eglot in Emacs 32 matches files to the project by it.
       (dir (file-name-as-directory (make-temp-file "markdown-calc" t)))
       (file (expand-file-name "report.md" dir)))
  (copy-file fixture file t)
  (find-file file)
  (text-mode)
  (eglot 'text-mode (cons 'transient dir) 'eglot-lsp-server
         (list "node" server "--stdio") "markdown")
  (markdown-calc-test-check "server connects" (markdown-calc-test-wait 10 #'eglot-current-server))
  (let ((info (plist-get (eglot--server-info (eglot-current-server)) :name)))
    (markdown-calc-test-check "server info" (equal info "markdown-calc-language-server") info))

  ;; Diagnostics: the Sum row divides by zero (line 7). The server must publish them, and
  ;; Eglot hands them to Flymake itself; Flymake is started by hand only if nothing arrives.
  (markdown-calc-test-check "diagnostics are published"
                            (markdown-calc-test-wait 10 (lambda () markdown-calc-test-published)))
  (unless (markdown-calc-test-wait 5 #'flymake-diagnostics)
    (flymake-start)
    (markdown-calc-test-wait 10 #'flymake-diagnostics))
  (let ((diag (car (flymake-diagnostics))))
    (markdown-calc-test-check "the error is on the Sum row"
                       (and diag (= (line-number-at-pos (flymake-diagnostic-beg diag)) 7)
                            (string-match-p "#DIV/0!" (flymake-diagnostic-text diag)))
                       (and diag (flymake-diagnostic-text diag))))

  ;; Hover over a computed cell (line 5).
  (goto-char (point-min))
  (forward-line 4)
  (forward-char 21)
  (let* ((hover (jsonrpc-request (eglot-current-server) :textDocument/hover
                                 (eglot--TextDocumentPositionParams)))
         (value (plist-get (plist-get hover :contents) :value)))
    (markdown-calc-test-check "hover shows the formula" (and value (string-match-p "D = B \\* C" value)) value))

  ;; Formatting recalculates the tables.
  (eglot-format-buffer)
  (let ((text (buffer-string)))
    (markdown-calc-test-check "format writes 13.50" (string-search "| Coffee | 3 | 4.50 | 13.50 |" text))
    (markdown-calc-test-check "format writes 6.00" (string-search "| Bun | 2 | 3.00 | 6.00 |" text)))

  (princ (format "Emacs %s: %s\n" emacs-version
                 (if (= markdown-calc-test-failures 0) "all checks passed"
                   (format "%d failed" markdown-calc-test-failures))))
  (ignore-errors (eglot-shutdown (eglot-current-server)))
  (kill-emacs (if (= markdown-calc-test-failures 0) 0 1)))
