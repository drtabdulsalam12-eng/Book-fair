# Catalogue import

The publisher downloads the template from the import screen, fills it and uploads the `.xlsx` file.
The file is checked first; nothing is saved until the publisher confirms.

| Column | Required | Notes |
|---|---|---|
| اسم الكتاب | yes | up to 200 characters |
| اسم الكاتب | yes | |
| اللغة | yes | عربي، إنجليزي، فرنسي، لغة أخرى |
| مترجم | no | نعم / لا |
| اسم المترجم | if translated | |
| عدد الصفحات | yes | a number |
| التصنيف | yes | one of the categories listed on the import screen |
| نبذة | no | 300 characters are kept |
| السعر | no | a number, in Egyptian pounds |

Rows are read literally. No language model is involved, so no book or value can be invented.
A row with the same title and author as an existing book updates that book.
