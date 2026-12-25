-- Seed starter data for CampusSaathi v1 MVP
-- Safe to run multiple times (ON CONFLICT DO NOTHING)

INSERT INTO skills (name, category) VALUES
    ('JavaScript', 'programming'),
    ('Python', 'programming'),
    ('C++', 'programming'),
    ('Java', 'programming'),
    ('HTML & CSS', 'web'),
    ('React', 'web'),
    ('Node.js', 'web'),
    ('SQL & PostgreSQL', 'database'),
    ('Data Structures & Algorithms', 'cs-core'),
    ('Operating Systems', 'cs-core'),
    ('Computer Networks', 'cs-core'),
    ('Git & GitHub', 'tools'),
    ('Linux', 'tools'),
    ('Docker', 'tools'),
    ('Machine Learning', 'ai-data'),
    ('UI/UX Design', 'design')
ON CONFLICT (name) DO NOTHING;

INSERT INTO campus_locations (name, building, description) VALUES
    ('Central Library - Ground Floor', 'Central Library', 'Quiet discussion tables near the entrance'),
    ('Central Library - Group Study Room', 'Central Library', 'Whiteboard available for pair coding & tutoring'),
    ('CS Department Seminar Hall', 'Academic Block A', 'Good for small study groups between lectures'),
    ('Innovation / Coding Lab', 'Academic Block B', 'Power outlets and Wi-Fi for laptop sessions'),
    ('Campus Canteen Lawn', 'Student Center', 'Casual spot for quick doubts & project chats'),
    ('Main Courtyard Benches', 'Main Quad', 'Open seating for evening discussions')
ON CONFLICT (name) DO NOTHING;
