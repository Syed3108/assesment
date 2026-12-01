# Loom — Size Ratio Builder

A client-side Angular application for importing an Excel catalogue, selecting products, assigning grades, and setting size ratios by grade and catalogue attributes.

## Requirements

- Node.js `22.22.3+` in the 22.x line, `24.15.0+` in the 24.x line, or `26.0.0+`
- npm

Angular 22 is the latest Angular major used by this project and requires a newer Node.js than older Node 22 releases.

## Run locally

```bash
npm install
npm start
```

Open [http://localhost:4200](http://localhost:4200). Use **Try sample catalogue** to load the included assignment workbook, or upload another `.xlsx` file.

## Workflow

1. Import an `.xlsx` workbook. The first worksheet must contain a product name or code and a size column. The app groups size rows by style and colour and reads available attribute fields from the workbook.
2. Choose a grade for each product and add it to the cart. Grades A–D are assigned in the app because the provided catalogue does not include a grade column.
3. Select one or more attributes such as Brick, Category, Neck, or Sleeve to define ratio groups. With multiple attributes selected, each distinct combination has its own ratio per grade.
4. Enter a non-negative whole-number ratio for each size available in that group. A size ratio is shared by all cart products in that attribute group and grade.
5. Save ratios in browser storage, then export the saved payload as JSON when needed.

The JSON download is an array of product entries with `title`, `style_code`, `colour`, `attribute_data`, `size`, and `grade` fields. Ratio values and the selected attributes are attached to each product. Saved data remains in the current browser and device; no server or account is required.

## Commands

```bash
npm start       # Development server
npm run build   # Production build
npm test        # Unit tests
```
