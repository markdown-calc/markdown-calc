;;; test.el --- Emacs (eglot) end-to-end test for mdcalc-language-server -*- lexical-binding: t -*-
;; Run: MDCALC_SERVER=/path/dist/server.js MDCALC_FIXTURE=fixture.md emacs --batch -l test.el
;; Exits with status 0 when every check passes.

(require 'eglot)
(require 'flymake)
(require 'project)

(defvar mdcalc-test-failures 0)

(defun mdcalc-test-check (name ok &optional detail)
  (if ok
      (princ (format "  ok   %s\n" name))
    (setq mdcalc-test-failures (1+ mdcalc-test-failures))
    (princ (format "  FAIL %s%s\n" name (if detail (format ": %s" detail) "")))))

(defun mdcalc-test-wait (seconds predicate)
  "Wait up to SECONDS for PREDICATE, processing server output."
  (let ((deadline (+ (float-time) seconds)))
    (while (and (not (funcall predicate)) (< (float-time) deadline))
      (accept-process-output nil 0.1))
    (funcall predicate)))

(let* ((server (or (getenv "MDCALC_SERVER") (error "MDCALC_SERVER is not set")))
       (fixture (or (getenv "MDCALC_FIXTURE") (error "MDCALC_FIXTURE is not set")))
       (dir (make-temp-file "mdcalc" t))
       (file (expand-file-name "report.md" dir)))
  (copy-file fixture file t)
  (find-file file)
  (text-mode)
  (eglot 'text-mode (cons 'transient dir) 'eglot-lsp-server
         (list "node" server "--stdio") "markdown")
  (mdcalc-test-check "server connects" (mdcalc-test-wait 10 #'eglot-current-server))
  (let ((info (plist-get (eglot--server-info (eglot-current-server)) :name)))
    (mdcalc-test-check "server info" (equal info "mdcalc-language-server") info))

  ;; Diagnostics: the Sum row divides by zero (line 7).
  (flymake-start)
  (mdcalc-test-check "diagnostics are published"
                     (mdcalc-test-wait 10 (lambda () (progn (flymake-start) (flymake-diagnostics)))))
  (let ((diag (car (flymake-diagnostics))))
    (mdcalc-test-check "the error is on the Sum row"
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
    (mdcalc-test-check "hover shows the formula" (and value (string-match-p "D = B \\* C" value)) value))

  ;; Formatting recalculates the tables.
  (eglot-format-buffer)
  (let ((text (buffer-string)))
    (mdcalc-test-check "format writes 13.50" (string-search "| Coffee | 3 | 4.50 | 13.50 |" text))
    (mdcalc-test-check "format writes 6.00" (string-search "| Bun | 2 | 3.00 | 6.00 |" text)))

  (princ (format "Emacs %s: %s\n" emacs-version
                 (if (= mdcalc-test-failures 0) "all checks passed"
                   (format "%d failed" mdcalc-test-failures))))
  (ignore-errors (eglot-shutdown (eglot-current-server)))
  (kill-emacs (if (= mdcalc-test-failures 0) 0 1)))
