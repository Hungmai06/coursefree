// Trusted schema from ALL_IN_ONE_V4.
export default {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "Khoahocfree – Học tiếng Anh / 22 chuyên đề ngữ pháp, gói import v2",
  "type": "object",
  "required": [
    "schemaVersion",
    "course",
    "importPolicy",
    "statistics",
    "topics",
    "lessons",
    "questions",
    "practiceSets",
    "exams",
    "sourceFiles",
    "duplicateCandidates"
  ],
  "properties": {
    "schemaVersion": {
      "const": "grammar-import.v1"
    },
    "course": {
      "type": "object",
      "required": [
        "id",
        "slug",
        "title",
        "status",
        "topicIds"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "slug": {
          "type": "string",
          "minLength": 1
        },
        "title": {
          "type": "string",
          "minLength": 1
        },
        "status": {
          "const": "draft"
        },
        "topicIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          },
          "uniqueItems": true
        }
      },
      "additionalProperties": true
    },
    "importPolicy": {
      "type": "object"
    },
    "statistics": {
      "type": "object"
    },
    "topics": {
      "type": "array",
      "minItems": 22,
      "maxItems": 22,
      "items": {
        "type": "object",
        "required": [
          "id",
          "order",
          "title",
          "lessonIds",
          "practiceSetIds",
          "examIds"
        ],
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1
          },
          "order": {
            "type": "integer",
            "minimum": 1
          },
          "title": {
            "type": "string",
            "minLength": 1
          },
          "lessonIds": {
            "type": "array",
            "items": {
              "type": "string",
              "minLength": 1
            },
            "uniqueItems": true
          },
          "practiceSetIds": {
            "type": "array",
            "items": {
              "type": "string",
              "minLength": 1
            },
            "uniqueItems": true
          },
          "examIds": {
            "type": "array",
            "items": {
              "type": "string",
              "minLength": 1
            },
            "uniqueItems": true
          }
        },
        "additionalProperties": true
      }
    },
    "lessons": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "id",
          "topicId",
          "order",
          "title",
          "theory",
          "practiceSetIds",
          "examIds"
        ],
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1
          },
          "topicId": {
            "type": "string",
            "minLength": 1
          },
          "order": {
            "type": "integer",
            "minimum": 1
          },
          "title": {
            "type": "string",
            "minLength": 1
          },
          "theory": {
            "type": "object",
            "required": [
              "summary",
              "sections"
            ],
            "properties": {
              "summary": {
                "type": "string",
                "minLength": 1
              },
              "sections": {
                "type": "array",
                "minItems": 1,
                "items": {
                  "type": "object",
                  "required": [
                    "id",
                    "type",
                    "title"
                  ],
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1
                    },
                    "type": {
                      "type": "string",
                      "minLength": 1
                    },
                    "title": {
                      "type": "string",
                      "minLength": 1
                    }
                  },
                  "additionalProperties": true
                }
              }
            },
            "additionalProperties": true
          },
          "practiceSetIds": {
            "type": "array",
            "items": {
              "type": "string",
              "minLength": 1
            },
            "uniqueItems": true
          },
          "examIds": {
            "type": "array",
            "items": {
              "type": "string",
              "minLength": 1
            },
            "uniqueItems": true
          }
        },
        "additionalProperties": true
      }
    },
    "questions": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "id",
          "topicId",
          "lessonId",
          "type",
          "origin",
          "status",
          "stem",
          "options",
          "answer",
          "explanation",
          "sourceOccurrences",
          "reviewFlags"
        ],
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1
          },
          "topicId": {
            "type": "string",
            "minLength": 1
          },
          "lessonId": {
            "type": [
              "string",
              "null"
            ]
          },
          "origin": {
            "enum": [
              "authored",
              "source_extract"
            ]
          },
          "status": {
            "enum": [
              "ready_for_review",
              "needs_review",
              "draft",
              "published",
              "archived"
            ]
          },
          "type": {
            "enum": [
              "single_choice",
              "fill_in",
              "unclassified",
              "multi_choice",
              "true_false",
              "rewrite",
              "order",
              "matching"
            ]
          },
          "stem": {
            "type": "string",
            "minLength": 1
          },
          "options": {
            "type": "array",
            "items": {
              "type": "object",
              "required": [
                "id",
                "text"
              ],
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1
                },
                "text": {
                  "type": "string",
                  "minLength": 1
                },
                "sourceLabel": {
                  "type": "string"
                }
              },
              "additionalProperties": true
            }
          },
          "answer": {
            "type": "object",
            "required": [
              "status",
              "correctOptionIds",
              "acceptedAnswers"
            ],
            "properties": {
              "status": {
                "enum": [
                  "missing",
                  "author_keyed",
                  "source_sample_verified",
                  "verified",
                  "conflict",
                  "source_candidate_unverified",
                  "ai_analyzed_unverified"
                ]
              },
              "correctOptionIds": {
                "type": "array",
                "items": {
                  "type": "string",
                  "minLength": 1
                },
                "uniqueItems": true
              },
              "acceptedAnswers": {
                "type": "array",
                "items": {
                  "type": "string",
                  "minLength": 1
                },
                "uniqueItems": true
              }
            },
            "additionalProperties": true
          },
          "explanation": {
            "type": [
              "string",
              "null"
            ]
          },
          "sourceOccurrences": {
            "type": "array",
            "items": {
              "type": "object",
              "required": [
                "sourceId",
                "pageStart",
                "pageEnd",
                "printedQuestionNumber",
                "occurrenceIndex"
              ],
              "properties": {
                "sourceId": {
                  "type": "string",
                  "minLength": 1
                },
                "pageStart": {
                  "type": "integer",
                  "minimum": 1
                },
                "pageEnd": {
                  "type": "integer",
                  "minimum": 1
                },
                "printedQuestionNumber": {
                  "type": "integer"
                },
                "occurrenceIndex": {
                  "type": "integer",
                  "minimum": 1
                }
              },
              "additionalProperties": true
            }
          },
          "reviewFlags": {
            "type": "array",
            "items": {
              "type": "string",
              "minLength": 1
            },
            "uniqueItems": true
          }
        },
        "additionalProperties": true,
        "allOf": [
          {
            "if": {
              "properties": {
                "origin": {
                  "const": "authored"
                }
              }
            },
            "then": {
              "properties": {
                "type": {
                  "enum": [
                    "single_choice",
                    "fill_in"
                  ]
                },
                "answer": {
                  "properties": {
                    "status": {
                      "const": "author_keyed"
                    }
                  }
                },
                "explanation": {
                  "type": "string",
                  "minLength": 1
                }
              }
            }
          },
          {
            "if": {
              "properties": {
                "origin": {
                  "const": "authored"
                },
                "type": {
                  "const": "single_choice"
                }
              }
            },
            "then": {
              "properties": {
                "options": {
                  "minItems": 4,
                  "maxItems": 4
                },
                "answer": {
                  "properties": {
                    "correctOptionIds": {
                      "minItems": 1,
                      "maxItems": 1
                    },
                    "acceptedAnswers": {
                      "maxItems": 0
                    }
                  }
                }
              }
            }
          },
          {
            "if": {
              "properties": {
                "origin": {
                  "const": "authored"
                },
                "type": {
                  "const": "fill_in"
                }
              }
            },
            "then": {
              "properties": {
                "options": {
                  "maxItems": 0
                },
                "answer": {
                  "properties": {
                    "acceptedAnswers": {
                      "minItems": 1
                    },
                    "correctOptionIds": {
                      "maxItems": 0
                    }
                  }
                }
              }
            }
          },
          {
            "if": {
              "properties": {
                "origin": {
                  "const": "source_extract"
                }
              }
            },
            "then": {
              "properties": {
                "status": {
                  "enum": [
                    "needs_review",
                    "draft"
                  ]
                },
                "sourceOccurrences": {
                  "minItems": 1
                }
              }
            }
          },
          {
            "if": {
              "properties": {
                "answer": {
                  "properties": {
                    "status": {
                      "const": "source_candidate_unverified"
                    }
                  },
                  "required": [
                    "status"
                  ]
                }
              }
            },
            "then": {
              "properties": {
                "answer": {
                  "required": [
                    "candidate"
                  ],
                  "properties": {
                    "correctOptionIds": {
                      "maxItems": 0
                    },
                    "acceptedAnswers": {
                      "maxItems": 0
                    },
                    "candidate": {
                      "type": "object",
                      "required": [
                        "proposedOptionId",
                        "sourceId",
                        "page"
                      ]
                    }
                  }
                }
              }
            }
          },
          {
            "if": {
              "properties": {
                "answer": {
                  "properties": {
                    "status": {
                      "const": "ai_analyzed_unverified"
                    }
                  }
                }
              }
            },
            "then": {
              "properties": {
                "answer": {
                  "required": [
                    "analysis"
                  ],
                  "properties": {
                    "correctOptionIds": {
                      "maxItems": 0
                    },
                    "acceptedAnswers": {
                      "maxItems": 0
                    },
                    "analysis": {
                      "type": "object",
                      "required": [
                        "proposedOptionId",
                        "proposedLabel",
                        "optionText",
                        "method",
                        "requiresAdminApproval",
                        "useForGrading"
                      ],
                      "properties": {
                        "proposedOptionId": {
                          "type": [
                            "string",
                            "null"
                          ]
                        },
                        "useForGrading": {
                          "const": false
                        },
                        "requiresAdminApproval": {
                          "const": true
                        },
                        "proposedAcceptedAnswers": {
                          "type": "array",
                          "items": {
                            "type": "string"
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        ]
      }
    },
    "practiceSets": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "id",
          "topicId",
          "lessonId",
          "title",
          "origin",
          "status",
          "questionIds"
        ],
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1
          },
          "topicId": {
            "type": "string",
            "minLength": 1
          },
          "lessonId": {
            "type": [
              "string",
              "null"
            ]
          },
          "origin": {
            "enum": [
              "authored",
              "source_extract"
            ]
          },
          "status": {
            "enum": [
              "ready_for_review",
              "needs_review",
              "draft",
              "published",
              "archived"
            ]
          },
          "title": {
            "type": "string",
            "minLength": 1
          },
          "questionIds": {
            "type": "array",
            "items": {
              "type": "string",
              "minLength": 1
            },
            "uniqueItems": true,
            "minItems": 1
          }
        },
        "additionalProperties": true
      }
    },
    "exams": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "id",
          "topicId",
          "lessonId",
          "title",
          "origin",
          "status",
          "durationSeconds",
          "items"
        ],
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1
          },
          "topicId": {
            "type": "string",
            "minLength": 1
          },
          "lessonId": {
            "type": [
              "string",
              "null"
            ]
          },
          "origin": {
            "enum": [
              "authored",
              "source_extract"
            ]
          },
          "status": {
            "enum": [
              "ready_for_review",
              "needs_review",
              "draft",
              "published",
              "archived"
            ]
          },
          "title": {
            "type": "string",
            "minLength": 1
          },
          "durationSeconds": {
            "type": [
              "integer",
              "null"
            ],
            "minimum": 1
          },
          "items": {
            "type": "array",
            "minItems": 1,
            "items": {
              "type": "object",
              "required": [
                "questionId",
                "position",
                "points"
              ],
              "properties": {
                "questionId": {
                  "type": "string",
                  "minLength": 1
                },
                "position": {
                  "type": "integer",
                  "minimum": 1
                },
                "points": {
                  "type": "number",
                  "exclusiveMinimum": 0
                }
              },
              "additionalProperties": true
            }
          }
        },
        "additionalProperties": true
      }
    },
    "sourceFiles": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "id",
          "archive",
          "path",
          "topicId",
          "sha256",
          "canonicalFileId",
          "rightsStatus"
        ],
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1
          },
          "archive": {
            "type": "string",
            "minLength": 1
          },
          "path": {
            "type": "string",
            "minLength": 1
          },
          "topicId": {
            "type": "string",
            "minLength": 1
          },
          "sha256": {
            "type": "string",
            "pattern": "^[0-9a-f]{64}$"
          },
          "canonicalFileId": {
            "type": "string",
            "minLength": 1
          },
          "rightsStatus": {
            "const": "unconfirmed"
          }
        },
        "additionalProperties": true
      }
    },
    "duplicateCandidates": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "id",
          "questionIds",
          "status"
        ],
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1
          },
          "questionIds": {
            "type": "array",
            "items": {
              "type": "string",
              "minLength": 1
            },
            "uniqueItems": true,
            "minItems": 2
          },
          "status": {
            "type": "string",
            "minLength": 1
          }
        },
        "additionalProperties": true
      }
    },
    "packageVersion": {
      "const": "4.0.0"
    },
    "uiPolicy": {
      "type": "object"
    },
    "answerKeysByExam": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "examId",
          "visibility",
          "entries"
        ],
        "properties": {
          "examId": {
            "type": "string"
          },
          "visibility": {
            "const": "admin_only"
          },
          "entries": {
            "type": "array",
            "items": {
              "type": "object",
              "required": [
                "position",
                "questionId",
                "status"
              ]
            }
          }
        }
      }
    },
    "sourceEvidenceQueue": {
      "type": "array"
    },
    "answerEvidenceAudit": {
      "type": "array"
    }
  },
  "additionalProperties": true
};
