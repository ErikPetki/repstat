import 'dart:convert';

import 'package:flutter/services.dart';

class SeedLoader {
  Future<List<Map<String, dynamic>>> loadList(String path) async {
    final raw = await rootBundle.loadString(path);
    final data = jsonDecode(raw) as List<dynamic>;
    return data.cast<Map<String, dynamic>>();
  }
}
