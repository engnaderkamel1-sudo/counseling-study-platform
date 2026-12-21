// بيانات وهيكلية المنهج الدراسي للسنة الأولى - معهد المشورة
// تقسيم رسمي شامل للمواد والمحاضرات وأرقام الصفحات
window.CURRICULUM_DATA = {
  id: "curriculum-year-1",
  title: "منهج السنة الأولى - معهد المشورة",
  subtitle: "المقرر الدراسي المعتمد: المواد، المحاضرات، وتطبيقات الاستبصار المشوري",
  fileName: "Oula Mashora Smart.pdf",
  pdfUrl: "./curriculum/oula_mashora_smart.pdf",
  backupPdfUrl: "./curriculum.pdf",
  totalPages: 104,
  subjects: [
    {
      id: "sub-ced-102",
      code: "CED 102",
      title: "النفس الإنسانية",
      icon: "🧠",
      color: "emerald",
      badgeColor: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800",
      description: "دراسة تكوين النفس، المفهوم الأرثوذكسي، تشريحها، الحيل الدفاعية، والاضطرابات النفسية ونشوء الاكتئاب",
      startPage: 4,
      endPage: 35,
      downloadUrl: "./curriculum/subjects/subject_1_nafs_insaneya.pdf",
      lectures: [
        {
          id: "lec-ced-102-1",
          order: 1,
          title: "النفس الإنسانية والمفهوم الأرثوذكسي",
          startPage: 5,
          endPage: 9,
          printedPages: "4 - 8",
          pdfUrl: "./curriculum/lectures/lec-ced-102-1.pdf",
          summary: "النفس في الفكر الأرثوذكسي، القلب والروح، جوهر وطاقة الإنسان، أمراض القلب والدموع الداخلية والخارجية.",
          topics: ["الفكر الأرثوذكسي والجوهر والطاقة", "حياة الصلاة وشبع النفس", "أمراض القلب والدموع الداخلية والخارجية"]
        },
        {
          id: "lec-ced-102-2",
          order: 2,
          title: "النفس الإنسانية / تشريحها / ووظائفها",
          startPage: 10,
          endPage: 13,
          printedPages: "9 - 12",
          pdfUrl: "./curriculum/lectures/lec-ced-102-2.pdf",
          summary: "العقل والكيان النفسي، فكرة الصراع النفسي، تصنيف فرويد للنفس (الهو، الأنا، الأنا الأعلى)، والصورة الذاتية.",
          topics: ["مفهوم الصراع النفسي", "تصنيف فرويد الثلاثي", "تكوين الصورة الذاتية والهوية"]
        },
        {
          id: "lec-ced-102-3",
          order: 3,
          title: "الحيل الدفاعية للنفس الإنسانية",
          startPage: 14,
          endPage: 15,
          printedPages: "13 - 14",
          pdfUrl: "./curriculum/lectures/lec-ced-102-3.pdf",
          summary: "ماهية الوسائل والحيل الدفاعية النفسية اللاشعورية، النكوص، التبرير، الإسقاط، وطرق التعامل مع الصدمات.",
          topics: ["تعريف الحيل والوسائل الدفاعية", "النكوص والهروب للماضي", "آليات التكيف غير السوي"]
        },
        {
          id: "lec-ced-102-4",
          order: 4,
          title: "الاضطرابات النفسية واضطراب الشخصية",
          startPage: 16,
          endPage: 22,
          printedPages: "15 - 21",
          pdfUrl: "./curriculum/lectures/lec-ced-102-4.pdf",
          summary: "التفرقة بين العرض النفسي والمرض النفسي، تصنيف الاضطرابات النفسية واضطرابات الشخصية، وتأثيرها على العلاقات.",
          topics: ["الفرق بين العرض والمرض", "أنواع اضطرابات الشخصية", "المؤشرات التشخيصية الأولية"]
        },
        {
          id: "lec-ced-102-5",
          order: 5,
          title: "كيف تنشأ الحالة النفسية / الاكتئاب",
          startPage: 23,
          endPage: 31,
          printedPages: "22 - 30",
          pdfUrl: "./curriculum/lectures/lec-ced-102-5.pdf",
          summary: "ديناميكية نشوء وتطور الحالة النفسية، أعراض الاكتئاب النفسي، أسبابه الروحية والنفسية، ومسارات العلاج والتعافي.",
          topics: ["آلية تشكل الأزمة النفسية", "أعراض الاكتئاب وأنواعه", "خطوات التعافي والدعم المشوري"]
        },
        {
          id: "lec-ced-102-6",
          order: 6,
          title: "المشاعر والأفكار",
          startPage: 32,
          endPage: 35,
          printedPages: "31 - 34",
          pdfUrl: "./curriculum/lectures/lec-ced-102-6.pdf",
          summary: "العلاقة التبادلية بين الفكرة والشعور والسلوك، تصحيح الأفكار المشوهة وإدارة المشاعر بوعي واستبصار.",
          topics: ["دائرة الفكرة والشعور والسلوك", "تشوهات التفكير الإدراكي", "إدارة المشاعر الصعبة"]
        }
      ]
    },
    {
      id: "sub-ced-101",
      code: "CED 101",
      title: "الشخصية الإنسانية",
      icon: "👤",
      color: "indigo",
      badgeColor: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800",
      description: "الاحتياجات النفسية الأساسية، تكوين الصورة الذاتية، ومقاييس ومعايير النضج النفسي والوجداني",
      startPage: 36,
      endPage: 57,
      downloadUrl: "./curriculum/subjects/subject_2_shakhseya_insaneya.pdf",
      lectures: [
        {
          id: "lec-ced-101-1",
          order: 1,
          title: "الاحتياجات النفسية الأساسية للإنسان",
          startPage: 37,
          endPage: 41,
          printedPages: "36 - 40",
          pdfUrl: "./curriculum/lectures/lec-ced-101-1.pdf",
          summary: "منظومة الاحتياجات الإنسانية: الأمان، القبول، المحبة، والتقدير وأثر الحرمان النفسي في الطفولة.",
          topics: ["الاحتياج للأمان والقبول", "أثر النقص والحرمان النفسي", "إشباع الاحتياجات بوعي"]
        },
        {
          id: "lec-ced-101-2",
          order: 2,
          title: "الصورة الذاتية",
          startPage: 42,
          endPage: 48,
          printedPages: "41 - 47",
          pdfUrl: "./curriculum/lectures/lec-ced-101-2.pdf",
          summary: "تكوين الصورة الذاتية، تشوهاتها الناتجة عن التربية، وبناء تقدير الذات الإيجابي والمستنير بنعمة الله.",
          topics: ["مكونات الصورة الذاتية", "تشوهات تقدير الذات", "إعادة بناء الهوية النفسية"]
        },
        {
          id: "lec-ced-101-3",
          order: 3,
          title: "النضج النفسي",
          startPage: 49,
          endPage: 52,
          printedPages: "48 - 51",
          pdfUrl: "./curriculum/lectures/lec-ced-101-3.pdf",
          summary: "مفهوم النضج النفسي والوجداني، التمييز بين النمو الجسدي والنمو النفسي، ومراحل الارتقاء الإنساني.",
          topics: ["تعريف النضج الوجداني", "الفرق بين السن البيولوجي والنفسي", "علامات التثبيت الطفولي"]
        },
        {
          id: "lec-ced-101-4",
          order: 4,
          title: "معايير النضج النفسي",
          startPage: 53,
          endPage: 57,
          printedPages: "52 - 56",
          pdfUrl: "./curriculum/lectures/lec-ced-101-4.pdf",
          summary: "علامات ومعايير الشخصية الناضجة، المرونة النفسية، تحمل المسؤولية، وإدارة العلاقات بحكمة وحدود سليمة.",
          topics: ["معايير الشخصية المتكاملة", "المرونة النفسية والحدود", "إدارة العلاقات بنضج"]
        }
      ]
    },
    {
      id: "sub-ced-103",
      code: "CED 103",
      title: "علم المشورة (أ)",
      icon: "🕊️",
      color: "amber",
      badgeColor: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800",
      description: "الجذور اللاهوتية والكتابية للمشورة، المشير الأعظم، الفارق بين سر الاعتراف والمشورة، وتاريخ العلم",
      startPage: 58,
      endPage: 72,
      downloadUrl: "./curriculum/subjects/subject_3_elm_mashora_a.pdf",
      lectures: [
        {
          id: "lec-ced-103-1",
          order: 1,
          title: "الجذور اللاهوتية للمشورة المسيحية",
          startPage: 59,
          endPage: 61,
          printedPages: "58 - 60",
          pdfUrl: "./curriculum/lectures/lec-ced-103-1.pdf",
          summary: "الأساس اللاهوتي والكتابي لخدمة المشورة، ورؤية الكنيسة للإنسان المخلوق على صورة الله ومثاله.",
          topics: ["اللاهوت وعلم النفس", "صورة الله في الإنسان", "الهدف الخلاصي من التعافي"]
        },
        {
          id: "lec-ced-103-2",
          order: 2,
          title: "المشير الأعظم",
          startPage: 62,
          endPage: 63,
          printedPages: "61 - 62",
          pdfUrl: "./curriculum/lectures/lec-ced-103-2.pdf",
          summary: "السيد المسيح كنموذج مطلق للمشير الأعظم: أساليبه المشورية في الحوار، الإصغاء العميق، وقبول الآخر.",
          topics: ["أسلوب المسيح في الحوار", "الإصغاء غير المشروط", "مواقف مشورية من الإنجيل"]
        },
        {
          id: "lec-ced-103-3",
          order: 3,
          title: "ما بين سر الاعتراف وخدمة المشورة",
          startPage: 64,
          endPage: 69,
          printedPages: "63 - 68",
          pdfUrl: "./curriculum/lectures/lec-ced-103-3.pdf",
          summary: "الحدود الفاصلة والتكاملية الدقيقة بين سر التوبة والاعتراف وبين الجلسة المشورية والدعم النفسي.",
          topics: ["دور أب الاعتراف ودور المشير", "نقاط الالتقاء والافتراق", "التكامل الكنسي الرعوي"]
        },
        {
          id: "lec-ced-103-4",
          order: 4,
          title: "دروس هامة من تاريخ علم المشورة",
          startPage: 70,
          endPage: 72,
          printedPages: "69 - 71",
          pdfUrl: "./curriculum/lectures/lec-ced-103-4.pdf",
          summary: "التطور التاريخي لحركات الإرشاد والمشورة النفسية والمسيحية، وأهم المحطات والرواد والدروس المستفادة.",
          topics: ["نشأة علم المشورة", "المدارس النفسية والإرشادية", "تأصيل المشورة كنسياً"]
        }
      ]
    },
    {
      id: "sub-ced-104",
      code: "CED 104",
      title: "علم المشورة (ب)",
      icon: "🤝",
      color: "sky",
      badgeColor: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border-sky-300 dark:border-sky-800",
      description: "ماهية وأهداف المشورة، الأساسيات الجوهرية، العلاقة المشورية، المبادئ الأخلاقية، والإشراف المهني",
      startPage: 73,
      endPage: 95,
      downloadUrl: "./curriculum/subjects/subject_4_elm_mashora_b.pdf",
      lectures: [
        {
          id: "lec-ced-104-1",
          order: 1,
          title: "المشورة ما هي؟ وما أهدافها؟",
          startPage: 74,
          endPage: 78,
          printedPages: "73 - 77",
          pdfUrl: "./curriculum/lectures/lec-ced-104-1.pdf",
          summary: "تعريف العملية المشورية، أهدافها الوقائية والعلاجية والنمائية، وتوضيح ما لا يعد مشورة.",
          topics: ["مفهوم الجلسة المشورية", "الأهداف الوقائية والعلاجية", "حدود الدور المشوري"]
        },
        {
          id: "lec-ced-104-2",
          order: 2,
          title: "الأساسيات الثمانية الجوهرية للمشورة",
          startPage: 79,
          endPage: 80,
          printedPages: "78 - 79",
          pdfUrl: "./curriculum/lectures/lec-ced-104-2.pdf",
          summary: "القواعد والركائز الثمانية لنجاح المقابلة المشورية وتحقيق الاستبصار ومساعدة المسترشد على النمو.",
          topics: ["ركائز المقابلة الناجحة", "تحقيق الاستبصار المشوري", "مهارات المشير الأساسية"]
        },
        {
          id: "lec-ced-104-3",
          order: 3,
          title: "العلاقة المشورية",
          startPage: 81,
          endPage: 82,
          printedPages: "80 - 81",
          pdfUrl: "./curriculum/lectures/lec-ced-104-3.pdf",
          summary: "ديناميكية بناء الثقة والتحالف العلاجي بين المشير والمسترشد، والتعاطف غير المشروط.",
          topics: ["بناء الثقة المشورية", "التحالف العلاجي الفعال", "التعاطف والحياد الواعي"]
        },
        {
          id: "lec-ced-104-4",
          order: 4,
          title: "لائحة المبادئ الأخلاقية للمشورة المسيحية",
          startPage: 83,
          endPage: 84,
          printedPages: "82 - 83",
          pdfUrl: "./curriculum/lectures/lec-ced-104-4.pdf",
          summary: "ميثاق الشرف الأخلاقي: السرية التامة، تجنب استغلال المسترشد، والحدود المهنية الصارمة.",
          topics: ["ميثاق السرية المهنية", "تجنب الاستغلال المزدوج", "الحدود الشخصية والأخلاقية"]
        },
        {
          id: "lec-ced-104-5",
          order: 5,
          title: "الإشراف المشوري (Supervision)",
          startPage: 85,
          endPage: 91,
          printedPages: "84 - 90",
          pdfUrl: "./curriculum/lectures/lec-ced-104-5.pdf",
          summary: "أهمية الإشراف الدوري للمشير، حماية المشير من الاحتراق النفسي، ومسؤوليات المشرف الخبير.",
          topics: ["أهمية الإشراف الدوري", "الوقاية من الاحتراق النفسي", "تقييم الحالات مع المشرف"]
        },
        {
          id: "lec-ced-104-6",
          order: 6,
          title: "بعض المحاذير في العملية المشورية",
          startPage: 92,
          endPage: 95,
          printedPages: "91 - 94",
          pdfUrl: "./curriculum/lectures/lec-ced-104-6.pdf",
          summary: "الأخطاء الشائعة، التحويل والتحويل العكسي، التعلق العاطفي، والتعامل مع الحالات الخطيرة.",
          topics: ["التحويل والتحويل العكسي", "مخاطر التعلق العاطفي", "التحويل للطبيب النفسي"]
        }
      ]
    },
    {
      id: "sub-neuro",
      code: "Neuro",
      title: "علم النفس العصبي",
      icon: "🧬",
      color: "rose",
      badgeColor: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-800",
      description: "فكرة مبسطة عن المخ والجهاز العصبي في ضوء الدراسات النفسية والمشورية",
      startPage: 96,
      endPage: 103,
      downloadUrl: "./curriculum/subjects/subject_5_neuropsychology.pdf",
      lectures: [
        {
          id: "lec-neuro-1",
          order: 1,
          title: "المخ والجهاز العصبي والدراسات النفسية",
          startPage: 97,
          endPage: 103,
          printedPages: "96 - 102",
          pdfUrl: "./curriculum/lectures/lec-neuro-1.pdf",
          summary: "تأثير كيمياء المخ والأعصاب على الانفعالات والمشاعر، وتكامل الجانب البيولوجي مع النفسي والروحي.",
          topics: ["تشريح الجهاز العصبي مبسطاً", "النواقل العصبية والانفعالات", "التكامل الجسدي والنفسي"]
        }
      ]
    }
  ]
};
