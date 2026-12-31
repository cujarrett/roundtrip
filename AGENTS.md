# roundtrip

A one-page site at [roundtrip.mattjarrett.dev](https://roundtrip.mattjarrett.dev). Plain JavaScript on a canvas, with no libraries and no bundler. Files are listed in the [README](./README.md).

## Rules

- **Never run `git add`, `git commit`, `git push`, or any git command that writes to the index, history or remotes.** Output the commands for the user to run.
- **Never add a `Co-Authored-By` trailer or a "Generated with" line** to commit messages or PR descriptions.
- **Always give a suggested commit message** when a task needs a commit. Give `git add`, with every file named, and the commit as two separate steps.
- **Every fact on the page is true of the live cluster.** Read it with `kubectl` before changing it.
- **Show public facts only.** Leave out visitors, their addresses, guest names and Secret data.
- **A new script goes in the `Dockerfile` twice:** the `COPY` list and the version line.
- **Scrutinize every new piece of complexity.** Each new dependency, file, setting or abstraction has to earn its place.

### Screen sizes

Check all three before calling a layout change done.

- 14 inch MacBook Pro: 1512 x 861
- iPhone 14 Pro: 393 x 660
- Apple Studio Display: 2560 x 1300

### Pre-commit safety check

Before telling the user to commit, run `/security-review`. Once it says the changes are safe, offer a suggested commit message.
